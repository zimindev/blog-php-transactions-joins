<?php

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
