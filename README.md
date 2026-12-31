# PHP PDO: Joins, Transactions and Relations 🔗

![PHP PDO: Joins, Transactions and Relations](cover.png)

> Tables with relations in PDO: JOIN, GROUP BY, orders with items without N+1, transactions, rollback, locks and unique keys.

📖 Read on the blog: [blog.zimin.dev/php-pdo-joins-transactions-relations](https://blog.zimin.dev/php-pdo-joins-transactions-relations/)

▶️ Live demo: [zimindev.github.io/blog-php-transactions-joins](https://zimindev.github.io/blog-php-transactions-joins/)

Hi, friends! One table is easy. An order with goods is already three tables, and all the changes in them must happen together or not at all. In the demo a real SQLite database works in your browser.

```php
<?php
$db = new PDO('sqlite::memory:');
$db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
$db->exec('PRAGMA foreign_keys = ON');
$db->exec("
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price INT, stock INT CHECK (stock >= 0));
    CREATE TABLE orders (id INTEGER PRIMARY KEY, client TEXT);
    CREATE TABLE items (order_id INT REFERENCES orders(id), product_id INT REFERENCES products(id), count INT, price INT);
    INSERT INTO products VALUES (1, 'Coffee', 240, 5), (2, 'Tea', 80, 1);
");

function createOrder(PDO $db, string $client, array $cart): string
{
    $db->beginTransaction();
    try {
        $db->prepare('INSERT INTO orders (client) VALUES (?)')->execute([$client]);
        $id = $db->lastInsertId();

        $take = $db->prepare('UPDATE products SET stock = stock - :n WHERE id = :id AND stock >= :n');
        $add = $db->prepare('INSERT INTO items SELECT ?, id, ?, price FROM products WHERE id = ?');
        foreach ($cart as $product => $count) {
            $take->execute(['n' => $count, 'id' => $product]);
            if ($take->rowCount() === 0) {
                throw new RuntimeException("not enough of product $product");
            }
            $add->execute([$id, $count, $product]);
        }
        $db->commit();
        return "✅ Order $id for $client";
    } catch (Throwable $e) {
        $db->rollBack();
        return "⛔ $client: {$e->getMessage()}";
    }
}

echo createOrder($db, 'Olena', [1 => 2, 2 => 1]), "\n";
echo createOrder($db, 'Max', [1 => 1, 2 => 1]), "\n\n";

echo 'Coffee left: ', $db->query('SELECT stock FROM products WHERE id = 1')->fetchColumn(), "\n";
$sql = 'SELECT o.id, o.client, COUNT(*) AS positions, SUM(i.count * i.price) AS total
        FROM orders o JOIN items i ON i.order_id = o.id GROUP BY o.id, o.client';
foreach ($db->query($sql) as $row) {
    echo "Order {$row['id']}, {$row['client']}: {$row['positions']} positions, {$row['total']} UAH\n";
}
```

There was one tea, and Olena took it. Max already had coffee in the order, but the transaction rolled back, and the coffee returned to the shelf: three are left and not two.

## A transaction

- `beginTransaction()`: from here everything is a draft.
- `commit()`: save all.
- `rollBack()`: as if nothing had happened.

Turn on exceptions, in PHP 8 they are on by default. And in MySQL the tables must be InnoDB: in MyISAM transactions quietly do nothing.

## Which JOIN

```sql
SELECT p.title, u.name
FROM posts p
JOIN users u ON u.id = p.user_id;          -- only posts that have an author

SELECT u.name, COUNT(p.id) AS posts
FROM users u
LEFT JOIN posts p ON p.user_id = u.id      -- all people, even without posts
GROUP BY u.id, u.name;
```

Count `COUNT(p.id)` and not `COUNT(*)`, otherwise a person without posts will get one.

## A list with nested data

A bad way is a query inside a loop: a hundred orders make a hundred and one queries. A good way is two queries:

```php
$orders = $db->query('SELECT * FROM orders ORDER BY id DESC LIMIT 50')->fetchAll();
$ids = array_column($orders, 'id');

if ($ids) {
    $marks = implode(',', array_fill(0, count($ids), '?'));
    $query = $db->prepare("SELECT order_id, product_id, count, price FROM items WHERE order_id IN ($marks)");
    $query->execute($ids);
    $items = $query->fetchAll(PDO::FETCH_GROUP);     // grouped by the first column
}
foreach ($orders as $order) {
    $rows = $items[$order['id']] ?? [];
}
```

## Why the price is copied

In `items` there is its own `price`. Tomorrow coffee will become more expensive, and the old order must not change.

## Two buyers and one product

```sql
UPDATE products SET stock = stock - 1 WHERE id = 2 AND stock >= 1
```

The check and the change are one query, so two people will not take the last tea. If first `SELECT` and then a decision in PHP are needed, lock the row:

```php
$row = $db->prepare('SELECT * FROM products WHERE id = ? FOR UPDATE');   // inside a transaction
```

## Keys look after order

```sql
CREATE TABLE items (
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    PRIMARY KEY (order_id, product_id),
    FOREIGN KEY (order_id) REFERENCES orders (id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE RESTRICT
);
```

The items will disappear together with the order, and a product that somebody has ordered cannot be deleted.

## Insert or update

```php
$db->prepare('INSERT INTO settings (name, value) VALUES (?, ?)
    ON DUPLICATE KEY UPDATE value = VALUES(value)')->execute([$name, $value]);
```

In SQLite and PostgreSQL it is `ON CONFLICT (name) DO UPDATE SET value = excluded.value`.

## Do not send a letter inside

Inside a transaction do only the work with the database. A letter cannot be taken back, and a slow request to a bank will hold the rows locked. First `commit()`, then everything else.

Read more: [Transactions in the PHP manual](https://www.php.net/manual/en/pdo.transactions.php).

## Code examples

The demo is in `index.html`, `style.css` and `script.js`. It runs real PHP in the browser with [php-wasm](https://github.com/seanmorris/php-wasm). All snippets from the article as separate files:

- [01-intro.php](examples/01-intro.php)
- [02-which-join.sql](examples/02-which-join.sql)
- [03-a-list-with-nested-data.php](examples/03-a-list-with-nested-data.php)
- [04-two-buyers-and-one-product.sql](examples/04-two-buyers-and-one-product.sql)
- [05-two-buyers-and-one-product.php](examples/05-two-buyers-and-one-product.php)
- [06-keys-look-after-order.sql](examples/06-keys-look-after-order.sql)
- [07-insert-or-update.php](examples/07-insert-or-update.php)

---

Author: [Sasha Zimin](https://zimin.dev) · Blog: [blog.zimin.dev](https://blog.zimin.dev)
