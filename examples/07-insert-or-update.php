<?php

$db->prepare('INSERT INTO settings (name, value) VALUES (?, ?)
    ON DUPLICATE KEY UPDATE value = VALUES(value)')->execute([$name, $value]);
