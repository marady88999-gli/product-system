require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const PORT = process.env.PORT || 3000;

const app = express();
app.use(cors());
app.use(express.json());

const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'product_db',
  waitForConnections: true,
  connectionLimit: 10,
});

/* ---------- Helpers ---------- */

// Send errors from async routes to the error handler at the bottom
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const orNull = (v) => {
  const s = str(v);
  return s === '' ? null : s;
};

/* ---------- Public routes ---------- */

app.get('/', (req, res) => res.json({ status: 'ok' }));

/* ---------- No login: every request is the built-in guest user ---------- */

app.use((req, res, next) => {
  req.user = { id: 1, username: 'guest' };
  next();
});

/* ---------- Products ---------- */

function parseProduct(b) {
  const name = str(b.name);
  const price = Number(b.price);
  const stock = Number(b.stock ?? 0);
  const category_id = Number(b.category_id);
  const supplier_id = Number(b.supplier_id);

  if (!name) return { error: 'Product name is required' };
  if (!Number.isFinite(price) || price < 0) return { error: 'Price must be a valid number' };
  if (!Number.isInteger(stock) || stock < 0) return { error: 'Stock must be a whole number' };
  if (!Number.isInteger(category_id) || !Number.isInteger(supplier_id)) {
    return { error: 'Category and supplier are required' };
  }
  return { value: { name, price, stock, category_id, supplier_id } };
}

app.get(
  '/products',
  wrap(async (req, res) => {
    const [rows] = await db.query(
      `SELECT p.id, p.name, p.price, p.stock, p.category_id, p.supplier_id,
              c.name AS category, s.name AS supplier
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       LEFT JOIN suppliers s ON s.id = p.supplier_id
       ORDER BY p.id DESC`
    );
    res.json(rows);
  })
);

app.post(
  '/products',
  wrap(async (req, res) => {
    const { error, value } = parseProduct(req.body);
    if (error) return res.status(400).json({ message: error });

    const [result] = await db.query(
      'INSERT INTO products (name, price, stock, category_id, supplier_id) VALUES (?, ?, ?, ?, ?)',
      [value.name, value.price, value.stock, value.category_id, value.supplier_id]
    );
    res.status(201).json({ id: result.insertId, message: 'Created' });
  })
);

app.put(
  '/products/:id',
  wrap(async (req, res) => {
    const { error, value } = parseProduct(req.body);
    if (error) return res.status(400).json({ message: error });

    const [result] = await db.query(
      'UPDATE products SET name=?, price=?, stock=?, category_id=?, supplier_id=? WHERE id=?',
      [value.name, value.price, value.stock, value.category_id, value.supplier_id, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Product not found' });
    res.json({ message: 'Updated' });
  })
);

app.delete(
  '/products/:id',
  wrap(async (req, res) => {
    const [result] = await db.query('DELETE FROM products WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: 'Product not found' });
    res.json({ message: 'Deleted' });
  })
);

/* ---------- Categories and Suppliers (same CRUD shape) ---------- */

// path, table and fields are fixed constants below, never user input
function registerCrud(path, table, fields, label) {
  const cols = fields.join(', ');
  const marks = fields.map(() => '?').join(', ');
  const sets = fields.map((f) => `${f}=?`).join(', ');

  const values = (body) => fields.map((f) => (f === 'name' ? str(body.name) : orNull(body[f])));

  app.get(
    `/${path}`,
    wrap(async (req, res) => {
      const [rows] = await db.query(`SELECT * FROM ${table} ORDER BY id`);
      res.json(rows);
    })
  );

  app.post(
    `/${path}`,
    wrap(async (req, res) => {
      if (!str(req.body.name)) return res.status(400).json({ message: 'Name is required' });
      const [result] = await db.query(
        `INSERT INTO ${table} (${cols}) VALUES (${marks})`,
        values(req.body)
      );
      res.status(201).json({ id: result.insertId, message: 'Created' });
    })
  );

  app.put(
    `/${path}/:id`,
    wrap(async (req, res) => {
      if (!str(req.body.name)) return res.status(400).json({ message: 'Name is required' });
      const [result] = await db.query(
        `UPDATE ${table} SET ${sets} WHERE id=?`,
        [...values(req.body), req.params.id]
      );
      if (result.affectedRows === 0) return res.status(404).json({ message: `${label} not found` });
      res.json({ message: 'Updated' });
    })
  );

  app.delete(
    `/${path}/:id`,
    wrap(async (req, res) => {
      const [result] = await db.query(`DELETE FROM ${table} WHERE id = ?`, [req.params.id]);
      if (result.affectedRows === 0) return res.status(404).json({ message: `${label} not found` });
      res.json({ message: 'Deleted' });
    })
  );
}

registerCrud('categories', 'categories', ['name', 'description'], 'Category');
registerCrud('suppliers', 'suppliers', ['name', 'phone', 'address'], 'Supplier');

/* ---------- Profile (one per logged-in user) ---------- */

app.get(
  '/profile',
  wrap(async (req, res) => {
    const [rows] = await db.query(
      'SELECT full_name, shop_name, phone, email, address FROM profiles WHERE user_id = ?',
      [req.user.id]
    );
    res.json(rows[0] || {});
  })
);

app.put(
  '/profile',
  wrap(async (req, res) => {
    const full_name = str(req.body.full_name);
    if (!full_name) return res.status(400).json({ message: 'Full name is required' });

    const email = orNull(req.body.email);
    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Invalid email address' });
    }

    await db.query(
      `INSERT INTO profiles (user_id, full_name, shop_name, phone, email, address)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         full_name = VALUES(full_name),
         shop_name = VALUES(shop_name),
         phone = VALUES(phone),
         email = VALUES(email),
         address = VALUES(address)`,
      [
        req.user.id,
        full_name,
        orNull(req.body.shop_name),
        orNull(req.body.phone),
        email,
        orNull(req.body.address),
      ]
    );
    res.json({ message: 'Saved' });
  })
);

/* ---------- Error handler ---------- */

app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === 'ER_ROW_IS_REFERENCED_2') {
    return res
      .status(409)
      .json({ message: 'Cannot delete: this item is still used by products.' });
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ message: 'Invalid category or supplier.' });
  }
  res.status(500).json({ message: 'Server error' });
});

app.listen(PORT, async () => {
  // The guest user (id 1) owns the profile row
  try {
    await db.query(
      "INSERT IGNORE INTO users (id, username, password_hash) VALUES (1, 'guest', '-')"
    );
  } catch (e) {
    console.error('Could not create guest user:', e.message);
  }
  console.log(`API running on http://localhost:${PORT}`);
});