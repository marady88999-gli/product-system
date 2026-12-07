CREATE DATABASE IF NOT EXISTS product_db;
USE product_db;

-- Login accounts (used by /register and /login in server.js)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL
);

-- Guest user (id 1): owns the profile when login is off (REQUIRE_LOGIN=false).
-- Safe to re-run; skipped if id 1 already exists.
INSERT IGNORE INTO users (id, username, password_hash) VALUES (1, 'guest', '-');

-- One profile per user (used by /profile in server.js)
CREATE TABLE IF NOT EXISTS profiles (
  user_id INT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  shop_name VARCHAR(100),
  phone VARCHAR(30),
  email VARCHAR(100),
  address VARCHAR(255),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS suppliers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20),
  address VARCHAR(255)
);

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  price DECIMAL(10,2) NOT NULL,
  stock INT DEFAULT 0,
  category_id INT,
  supplier_id INT,
  FOREIGN KEY (category_id) REFERENCES categories(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
);

-- Sample data (only inserted while the table is empty, so re-running is safe)
INSERT INTO categories (name, description)
SELECT * FROM (
  SELECT 'Drinks' AS name, 'Beverages and juices' AS description
  UNION ALL
  SELECT 'Snacks', 'Chips and cookies'
) AS t
WHERE NOT EXISTS (SELECT 1 FROM categories);

INSERT INTO suppliers (name, phone, address)
SELECT * FROM (
  SELECT 'Angkor Supply' AS name, '012345678' AS phone, 'Phnom Penh' AS address
  UNION ALL
  SELECT 'Khmer Foods', '098765432', 'Siem Reap'
) AS t
WHERE NOT EXISTS (SELECT 1 FROM suppliers);

INSERT INTO products (name, price, stock, category_id, supplier_id)
SELECT * FROM (
  SELECT 'Orange Juice' AS name, 1.50 AS price, 100 AS stock,
         (SELECT id FROM categories WHERE name = 'Drinks' LIMIT 1) AS category_id,
         (SELECT id FROM suppliers WHERE name = 'Angkor Supply' LIMIT 1) AS supplier_id
  UNION ALL
  SELECT 'Potato Chips', 0.80, 200,
         (SELECT id FROM categories WHERE name = 'Snacks' LIMIT 1),
         (SELECT id FROM suppliers WHERE name = 'Khmer Foods' LIMIT 1)
) AS t
WHERE NOT EXISTS (SELECT 1 FROM products);