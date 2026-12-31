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
