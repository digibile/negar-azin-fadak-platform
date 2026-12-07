<?php
declare(strict_types=1);
namespace Sookar\Database;

final class Database
{
    private static ?\PDO $pdo = null;
    public static function connection(): \PDO {
        if (self::$pdo instanceof \PDO) return self::$pdo;
        $config = $GLOBALS['sookar_config']['database'] ?? [];
        $host = (string)($config['host'] ?? '127.0.0.1');
        $port = (int)($config['port'] ?? 3306);
        $name = (string)($config['name'] ?? '');
        $charset = 'utf8mb4';
        $dsn = "mysql:host={$host};port={$port};dbname={$name};charset={$charset}";
        self::$pdo = new \PDO($dsn, (string)($config['user'] ?? ''), (string)($config['password'] ?? ''), [
            \PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
            \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC,
            \PDO::ATTR_EMULATE_PREPARES => false,
            \PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
        return self::$pdo;
    }
}
