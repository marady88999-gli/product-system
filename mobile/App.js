import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import axios from 'axios';
import { Ionicons } from '@expo/vector-icons';

const API = 'http://192.168.88.146:3000';
const LOW_STOCK = 10;

const C = {
  primary: '#4f46e5',
  primaryLight: '#eef2ff',
  bg: '#f4f5fb',
  card: '#ffffff',
  text: '#111827',
  muted: '#6b7280',
  border: '#e5e7eb',
};

const emptyForm = {
  name: '',
  price: '',
  stock: '',
  category_id: '',
  supplier_id: '',
};

const errorMessage = (error, fallback) =>
  error?.response?.data?.message || fallback;

const fmt = (value) =>
  Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

const AVATARS = [
  ['#e0e7ff', '#4338ca'],
  ['#fce7f3', '#be185d'],
  ['#dcfce7', '#15803d'],
  ['#ffedd5', '#c2410c'],
  ['#cffafe', '#0e7490'],
  ['#fef9c3', '#a16207'],
];

const iconFor = (name = '') => {
  const value = name.toLowerCase();
  if (/drink|juice|beverage|water|soda/.test(value)) return '🥤';
  if (/snack|chip|candy/.test(value)) return '🍿';
  if (/sea|fish|meat|food/.test(value)) return '🍽';
  if (/fruit|veg/.test(value)) return '🍎';
  return null;
};

const stockInfo = (stock) => {
  const value = Number(stock);
  if (value <= 0) return ['#fee2e2', '#b91c1c', 'Out of stock'];
  if (value < LOW_STOCK) return ['#fef3c7', '#b45309', `Low: ${value}`];
  return ['#dcfce7', '#15803d', `${value} in stock`];
};

const Avatar = ({ seed, label, emoji }) => {
  const [backgroundColor, foregroundColor] =
    AVATARS[Number(seed || 0) % AVATARS.length];

  return (
    <View style={[styles.avatar, { backgroundColor }]}>
      {emoji ? (
        <Text style={styles.avatarEmoji}>{emoji}</Text>
      ) : (
        <Text style={[styles.avatarText, { color: foregroundColor }]}>
          {(label || '?').charAt(0).toUpperCase()}
        </Text>
      )}
    </View>
  );
};

const ScreenHeader = ({ title, subtitle, children }) => (
  <View style={styles.header}>
    <Text style={styles.title}>{title}</Text>
    {!!subtitle && <Text style={styles.subtitle}>{subtitle}</Text>}
    {children}
  </View>
);

const Stat = ({ label, value }) => (
  <View style={styles.stat}>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const IconBtn = ({ icon, onPress, accessibilityLabel }) => (
  <TouchableOpacity
    accessibilityLabel={accessibilityLabel}
    style={styles.iconBtn}
    onPress={onPress}
  >
    <Text style={styles.iconText}>{icon}</Text>
  </TouchableOpacity>
);

const Fab = ({ onPress }) => (
  <TouchableOpacity
    accessibilityLabel="Add"
    style={styles.fab}
    onPress={onPress}
    activeOpacity={0.85}
  >
    <Text style={styles.fabText}>+</Text>
  </TouchableOpacity>
);

const Field = ({ label, ...inputProps }) => (
  <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput
      style={styles.input}
      placeholderTextColor="#9ca3af"
      {...inputProps}
    />
  </View>
);

const Chips = ({ items, value, onSelect }) => (
  <View style={styles.chipRow}>
    {items.map((item) => {
      const active = String(item.id) === value;
      return (
        <TouchableOpacity
          key={item.id}
          style={[styles.chip, active && styles.chipActive]}
          onPress={() => onSelect(String(item.id))}
        >
          <Text style={[styles.chipText, active && styles.chipTextActive]}>
            {item.name}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

const ModalButtons = ({ onCancel, onSave }) => (
  <View style={styles.modalActions}>
    <TouchableOpacity
      style={[styles.actionButton, styles.cancelButton]}
      onPress={onCancel}
    >
      <Text style={styles.cancelText}>Cancel</Text>
    </TouchableOpacity>
    <TouchableOpacity
      style={[styles.actionButton, styles.saveButton]}
      onPress={onSave}
    >
      <Text style={styles.saveText}>Save</Text>
    </TouchableOpacity>
  </View>
);

const TABS = [
  { key: 'products', label: 'Products', icon: 'cube' },
  { key: 'categories', label: 'Categories', icon: 'pricetags' },
  { key: 'suppliers', label: 'Suppliers', icon: 'bus' },
];

const TabBar = ({ tab, onChange }) => (
  <View style={styles.tabBar}>
    {TABS.map((item) => {
      const active = item.key === tab;
      return (
        <TouchableOpacity
          key={item.key}
          style={styles.tabItem}
          onPress={() => onChange(item.key)}
          activeOpacity={0.7}
          accessibilityRole="tab"
          accessibilityState={{ selected: active }}
        >
          <View style={[styles.tabPill, active && styles.tabPillActive]}>
            <Ionicons
              name={active ? item.icon : `${item.icon}-outline`}
              size={24}
              color={active ? C.primary : C.muted}
            />
          </View>
          <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
            {item.label}
          </Text>
        </TouchableOpacity>
      );
    })}
  </View>
);

/* ---------- Products ---------- */

function ProductsScreen({ categories, suppliers }) {
  const [products, setProducts] = useState([]);
  const [modal, setModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [query, setQuery] = useState('');
  const [filterCat, setFilterCat] = useState(null);

  const load = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/products`);
      setProducts(response.data);
    } catch (error) {
      Alert.alert('Error', errorMessage(error, 'Cannot connect to the API. Check the IP and Wi-Fi.'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(
    () => ({
      low: products.filter((product) => Number(product.stock) < LOW_STOCK).length,
      value: products.reduce(
        (sum, product) => sum + Number(product.price) * Number(product.stock),
        0,
      ),
    }),
    [products],
  );

  const visible = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return products.filter(
      (product) =>
        (!filterCat || String(product.category_id) === String(filterCat)) &&
        (!normalizedQuery ||
          product.name.toLowerCase().includes(normalizedQuery)),
    );
  }, [products, query, filterCat]);

  const openAdd = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      category_id: String(categories[0]?.id ?? ''),
      supplier_id: String(suppliers[0]?.id ?? ''),
    });
    setModal(true);
  };

  const openEdit = (product) => {
    setEditingId(product.id);
    setForm({
      name: product.name,
      price: String(product.price),
      stock: String(product.stock),
      category_id: String(product.category_id ?? ''),
      supplier_id: String(product.supplier_id ?? ''),
    });
    setModal(true);
  };

  const save = async () => {
    const name = form.name.trim();
    const price = Number(form.price);
    const stock = Number(form.stock || 0);
    const categoryId = Number(form.category_id);
    const supplierId = Number(form.supplier_id);

    if (!name || !form.price.trim()) {
      return Alert.alert(
        'Missing information',
        'Please fill in the product name and price.',
      );
    }
    if (
      !Number.isFinite(price) ||
      !Number.isFinite(stock) ||
      !Number.isInteger(categoryId) ||
      !Number.isInteger(supplierId)
    ) {
      return Alert.alert(
        'Invalid information',
        'Enter valid numbers for price, stock, category, and supplier.',
      );
    }
    if (!categories.length || !suppliers.length) {
      return Alert.alert(
        'Missing information',
        'Add at least one category and one supplier before saving a product.',
      );
    }

    const body = {
      name,
      price,
      stock,
      category_id: categoryId,
      supplier_id: supplierId,
    };

    try {
      if (editingId) {
        await axios.put(`${API}/products/${editingId}`, body);
      } else {
        await axios.post(`${API}/products`, body);
      }
      setModal(false);
      await load();
    } catch (error) {
      Alert.alert('Error', errorMessage(error, 'Save failed.'));
    }
  };

  const remove = (product) => {
    Alert.alert('Delete', `Delete "${product.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await axios.delete(`${API}/products/${product.id}`);
            await load();
          } catch (error) {
            Alert.alert('Error', errorMessage(error, 'Delete failed.'));
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Products" subtitle="Manage your inventory">
        <View style={styles.statRow}>
          <Stat label="Items" value={products.length} />
          <Stat label="Low stock" value={stats.low} />
          <Stat label="Value" value={`$${fmt(stats.value)}`} />
        </View>
      </ScreenHeader>

      <View style={styles.searchBox}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Search products..."
          placeholderTextColor="#9ca3af"
          value={query}
          onChangeText={setQuery}
        />
        {!!query && (
          <TouchableOpacity onPress={() => setQuery('')}>
            <Text style={styles.clearText}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.horizontalFilters}
        contentContainerStyle={styles.filterRow}
      >
        <TouchableOpacity
          style={[styles.filterChip, !filterCat && styles.filterChipActive]}
          onPress={() => setFilterCat(null)}
        >
          <Text style={[styles.filterText, !filterCat && styles.filterTextActive]}>
            All
          </Text>
        </TouchableOpacity>
        {categories.map((category) => {
          const active = String(filterCat) === String(category.id);
          return (
            <TouchableOpacity
              key={category.id}
              style={[styles.filterChip, active && styles.filterChipActive]}
              onPress={() => setFilterCat(active ? null : category.id)}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {category.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <FlatList
        data={visible}
        keyExtractor={(item) => String(item.id)}
        refreshing={false}
        onRefresh={load}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>📭</Text>
            <Text style={styles.emptyText}>
              {query || filterCat ? 'No matching products' : 'No products yet'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const [backgroundColor, color, label] = stockInfo(item.stock);
          return (
            <View style={styles.card}>
              <Avatar
                seed={item.category_id}
                emoji={iconFor(item.category)}
                label={item.name}
              />
              <View style={styles.productDetails}>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.meta} numberOfLines={1}>
                  {item.category || 'No category'} • {item.supplier || 'No supplier'}
                </Text>
                <View style={styles.priceRow}>
                  <Text style={styles.price}>
                    ${Number(item.price).toFixed(2)}
                  </Text>
                  <View style={[styles.badge, { backgroundColor }]}>
                    <Text style={[styles.badgeText, { color }]}>{label}</Text>
                  </View>
                </View>
              </View>
              <View style={styles.actions}>
                <IconBtn
                  icon="✏️"
                  accessibilityLabel={`Edit ${item.name}`}
                  onPress={() => openEdit(item)}
                />
                <IconBtn
                  icon="🗑"
                  accessibilityLabel={`Delete ${item.name}`}
                  onPress={() => remove(item)}
                />
              </View>
            </View>
          );
        }}
      />

      <Fab onPress={openAdd} />

      <Modal
        visible={modal}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {editingId ? 'Edit product' : 'New product'}
              </Text>
              <Field
                label="Product name"
                placeholder="e.g. Coca Cola"
                value={form.name}
                onChangeText={(name) => setForm((current) => ({ ...current, name }))}
                autoCapitalize="words"
              />
              <View style={styles.formRow}>
                <View style={styles.formColumn}>
                  <Field
                    label="Price ($)"
                    placeholder="0.00"
                    value={form.price}
                    onChangeText={(price) => setForm((current) => ({ ...current, price }))}
                    keyboardType="decimal-pad"
                  />
                </View>
                <View style={styles.formColumn}>
                  <Field
                    label="Stock"
                    placeholder="0"
                    value={form.stock}
                    onChangeText={(stock) => setForm((current) => ({ ...current, stock }))}
                    keyboardType="number-pad"
                  />
                </View>
              </View>

              <Text style={styles.label}>Category</Text>
              {categories.length ? (
                <Chips
                  items={categories}
                  value={form.category_id}
                  onSelect={(category_id) =>
                    setForm((current) => ({ ...current, category_id }))
                  }
                />
              ) : (
                <Text style={styles.helperText}>Create a category first.</Text>
              )}

              <Text style={styles.label}>Supplier</Text>
              {suppliers.length ? (
                <Chips
                  items={suppliers}
                  value={form.supplier_id}
                  onSelect={(supplier_id) =>
                    setForm((current) => ({ ...current, supplier_id }))
                  }
                />
              ) : (
                <Text style={styles.helperText}>Create a supplier first.</Text>
              )}

              <ModalButtons
                onCancel={() => setModal(false)}
                onSave={save}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/* ---------- Categories / Suppliers ---------- */

function ManageScreen({
  title,
  singular,
  endpoint,
  items,
  reload,
  fields,
  subtitle,
  emojiFor,
}) {
  const [modal, setModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({});

  const openAdd = () => {
    setEditingId(null);
    setForm(Object.fromEntries(fields.map((field) => [field.key, ''])));
    setModal(true);
  };

  const openEdit = (item) => {
    setEditingId(item.id);
    setForm(
      Object.fromEntries(
        fields.map((field) => [
          field.key,
          item[field.key] == null ? '' : String(item[field.key]),
        ]),
      ),
    );
    setModal(true);
  };

  const save = async () => {
    const body = Object.fromEntries(
      fields.map((field) => [field.key, (form[field.key] || '').trim()]),
    );
    if (!body.name) {
      return Alert.alert('Missing information', 'Please fill in the name.');
    }

    try {
      if (editingId) {
        await axios.put(`${API}/${endpoint}/${editingId}`, body);
      } else {
        await axios.post(`${API}/${endpoint}`, body);
      }
      setModal(false);
      await reload();
    } catch (error) {
      Alert.alert('Error', errorMessage(error, 'Save failed.'));
    }
  };

  const remove = (item) => {
    Alert.alert('Delete', `Delete "${item.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await axios.delete(`${API}/${endpoint}/${item.id}`);
            await reload();
          } catch (error) {
            Alert.alert('Error', errorMessage(error, 'Delete failed.'));
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title={title} subtitle={`${items.length} total`} />
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        refreshing={false}
        onRefresh={reload}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>📭</Text>
            <Text style={styles.emptyText}>No {title.toLowerCase()} yet</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Avatar
              seed={item.id}
              emoji={emojiFor ? emojiFor(item) : null}
              label={item.name}
            />
            <View style={styles.productDetails}>
              <Text style={styles.name} numberOfLines={1}>
                {item.name}
              </Text>
              {!!subtitle(item) && (
                <Text style={styles.meta} numberOfLines={2}>
                  {subtitle(item)}
                </Text>
              )}
            </View>
            <View style={styles.actions}>
              <IconBtn
                icon="✏️"
                accessibilityLabel={`Edit ${item.name}`}
                onPress={() => openEdit(item)}
              />
              <IconBtn
                icon="🗑"
                accessibilityLabel={`Delete ${item.name}`}
                onPress={() => remove(item)}
              />
            </View>
          </View>
        )}
      />
      <Fab onPress={openAdd} />

      <Modal
        visible={modal}
        transparent
        animationType="fade"
        onRequestClose={() => setModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalScrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {editingId ? `Edit ${singular}` : `New ${singular}`}
              </Text>
              {fields.map((field) => (
                <Field
                  key={field.key}
                  label={field.label}
                  placeholder={field.placeholder}
                  value={form[field.key] || ''}
                  onChangeText={(value) =>
                    setForm((current) => ({ ...current, [field.key]: value }))
                  }
                  keyboardType={field.keyboard || 'default'}
                />
              ))}
              <ModalButtons
                onCancel={() => setModal(false)}
                onSave={save}
              />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/* ---------- Profile (edit) ---------- */

const PROFILE_FIELDS = [
  { key: 'full_name', label: 'Full name', placeholder: 'e.g. Suo Marady' },
  { key: 'shop_name', label: 'Shop name', placeholder: 'Optional' },
  { key: 'phone', label: 'Phone', placeholder: 'Optional', keyboard: 'phone-pad' },
  { key: 'email', label: 'Email', placeholder: 'Optional', keyboard: 'email-address' },
  { key: 'address', label: 'Address', placeholder: 'Optional' },
];

function ProfileModal({ visible, onClose }) {
  const [form, setForm] = useState({});

  useEffect(() => {
    if (!visible) return;
    (async () => {
      try {
        const response = await axios.get(`${API}/profile`);
        setForm(
          Object.fromEntries(
            PROFILE_FIELDS.map((field) => [
              field.key,
              response.data?.[field.key] == null
                ? ''
                : String(response.data[field.key]),
            ]),
          ),
        );
      } catch (error) {
        Alert.alert('Error', errorMessage(error, 'Cannot load profile.'));
      }
    })();
  }, [visible]);

  const save = async () => {
    const body = Object.fromEntries(
      PROFILE_FIELDS.map((field) => [field.key, (form[field.key] || '').trim()]),
    );
    if (!body.full_name) {
      return Alert.alert('Missing information', 'Please fill in your full name.');
    }
    try {
      await axios.put(`${API}/profile`, body);
      Alert.alert('Saved', 'Profile updated.');
      onClose();
    } catch (error) {
      Alert.alert('Error', errorMessage(error, 'Save failed.'));
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <ScrollView
          contentContainerStyle={styles.modalScrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Edit profile</Text>
            {PROFILE_FIELDS.map((field) => (
              <Field
                key={field.key}
                label={field.label}
                placeholder={field.placeholder}
                value={form[field.key] || ''}
                onChangeText={(value) =>
                  setForm((current) => ({ ...current, [field.key]: value }))
                }
                keyboardType={field.keyboard || 'default'}
                autoCapitalize={field.key === 'email' ? 'none' : 'sentences'}
              />
            ))}
            <ModalButtons onCancel={onClose} onSave={save} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

/* ---------- App ---------- */

export default function App() {
  const [profileOpen, setProfileOpen] = useState(false);
  const [tab, setTab] = useState('products');
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);

  const loadCategories = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/categories`);
      setCategories(response.data);
    } catch (error) {
      Alert.alert('Error', errorMessage(error, 'Cannot load categories.'));
    }
  }, []);

  const loadSuppliers = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/suppliers`);
      setSuppliers(response.data);
    } catch (error) {
      Alert.alert('Error', errorMessage(error, 'Cannot load suppliers.'));
    }
  }, []);

  useEffect(() => {
    loadCategories();
    loadSuppliers();
  }, [loadCategories, loadSuppliers]);

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={C.primary}
      />
      <View style={styles.main}>
        {tab === 'products' && (
          <ProductsScreen categories={categories} suppliers={suppliers} />
        )}
        {tab === 'categories' && (
          <ManageScreen
            title="Categories"
            singular="category"
            endpoint="categories"
            items={categories}
            reload={loadCategories}
            fields={[
              { key: 'name', label: 'Category name', placeholder: 'e.g. Drinks' },
              { key: 'description', label: 'Description', placeholder: 'Optional' },
            ]}
            subtitle={(item) => item.description}
            emojiFor={(item) => iconFor(item.name)}
          />
        )}
        {tab === 'suppliers' && (
          <ManageScreen
            title="Suppliers"
            singular="supplier"
            endpoint="suppliers"
            items={suppliers}
            reload={loadSuppliers}
            fields={[
              { key: 'name', label: 'Supplier name', placeholder: 'e.g. Angkor Supply' },
              { key: 'phone', label: 'Phone', placeholder: 'Optional', keyboard: 'phone-pad' },
              { key: 'address', label: 'Address', placeholder: 'Optional' },
            ]}
            subtitle={(item) =>
              [item.phone, item.address].filter(Boolean).join(' • ')
            }
            emojiFor={() => '🚚'}
          />
        )}
        <TouchableOpacity
          accessibilityLabel="Edit profile"
          style={styles.profileBtn}
          onPress={() => setProfileOpen(true)}
          activeOpacity={0.85}
        >
          <Ionicons name="person-outline" size={22} color="#ffffff" />
        </TouchableOpacity>
      </View>
      <TabBar tab={tab} onChange={setTab} />
      <ProfileModal
        visible={profileOpen}
        onClose={() => setProfileOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  main: { flex: 1 },
  screen: { flex: 1 },
  header: {
    backgroundColor: C.primary,
    paddingTop:
      (Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 50) + 8,
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  title: { color: '#ffffff', fontSize: 26, fontWeight: '800' },
  subtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 14, marginTop: 2 },
  statRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  stat: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  statValue: { color: '#ffffff', fontSize: 18, fontWeight: '800' },
  statLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.card,
    borderRadius: 14,
    marginHorizontal: 16,
    marginTop: 14,
    paddingHorizontal: 14,
    gap: 8,
    elevation: 2,
  },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, color: C.text, fontSize: 15, paddingVertical: 11 },
  clearText: { color: C.muted, fontSize: 16, padding: 4 },
  horizontalFilters: { flexGrow: 0 },
  filterRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  filterChip: {
    backgroundColor: C.card,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: C.border,
  },
  filterChipActive: { backgroundColor: C.primary, borderColor: C.primary },
  filterText: { color: C.muted, fontWeight: '600' },
  filterTextActive: { color: '#ffffff' },
  listContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 100 },
  card: {
    backgroundColor: C.card,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEmoji: { fontSize: 22 },
  avatarText: { fontSize: 20, fontWeight: '800' },
  productDetails: { flex: 1 },
  name: { color: C.text, fontSize: 16, fontWeight: '700' },
  meta: { color: C.muted, fontSize: 13, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  price: { color: C.primary, fontSize: 16, fontWeight: '800' },
  badge: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { fontSize: 11, fontWeight: '700' },
  actions: { gap: 8 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { fontSize: 16 },
  emptyBox: { alignItems: 'center', marginTop: 50 },
  emptyIcon: { fontSize: 48 },
  emptyText: { color: C.muted, fontSize: 16, marginTop: 8 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: C.primary,
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  fabText: { color: '#ffffff', fontSize: 32, lineHeight: 36, fontWeight: '400' },
  profileBtn: {
    position: 'absolute',
    top: (Platform.OS === 'android' ? StatusBar.currentHeight || 24 : 50) + 6,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: C.card,
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
    elevation: 16,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: -2 },
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabPill: {
    width: 64,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tabPillActive: { backgroundColor: C.primaryLight },
  tabLabel: { color: C.muted, fontSize: 12, fontWeight: '500', marginTop: 4 },
  tabLabelActive: { color: C.primary, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalScrollContent: { flexGrow: 1, justifyContent: 'center' },
  modalCard: {
    backgroundColor: C.card,
    borderRadius: 24,
    padding: 22,
  },
  modalTitle: { color: C.text, fontSize: 22, fontWeight: '800', marginBottom: 16 },
  field: { marginBottom: 12 },
  label: { color: C.muted, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: C.bg,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 12,
    color: C.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  formRow: { flexDirection: 'row', gap: 10 },
  formColumn: { flex: 1 },
  helperText: { color: C.muted, marginBottom: 14 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: C.card,
  },
  chipActive: { backgroundColor: C.primary, borderColor: C.primary },
  chipText: { color: '#374151' },
  chipTextActive: { color: '#ffffff', fontWeight: '700' },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  actionButton: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  cancelButton: { backgroundColor: '#e5e7eb' },
  saveButton: { backgroundColor: C.primary },
  cancelText: { color: '#374151', fontWeight: '700', fontSize: 15 },
  saveText: { color: '#ffffff', fontWeight: '700', fontSize: 15 },
});