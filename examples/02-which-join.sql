SELECT p.title, u.name
FROM posts p
JOIN users u ON u.id = p.user_id;          -- only posts that have an author

SELECT u.name, COUNT(p.id) AS posts
FROM users u
LEFT JOIN posts p ON p.user_id = u.id      -- all people, even without posts
GROUP BY u.id, u.name;
