<?php

$row = $db->prepare('SELECT * FROM products WHERE id = ? FOR UPDATE');   // inside a transaction
