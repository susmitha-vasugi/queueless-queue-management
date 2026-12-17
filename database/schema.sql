-- Queueless database schema for local development.
CREATE DATABASE IF NOT EXISTS queueless_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE queueless_db;

CREATE TABLE IF NOT EXISTS admin_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_admin_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS services (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  service_name VARCHAR(100) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_services_service_name (service_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS queue_tokens (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  service_id INT UNSIGNED NOT NULL,
  queue_date DATE NOT NULL,
  token_number INT UNSIGNED NOT NULL,
  visitor_name VARCHAR(100) NOT NULL,
  mobile VARCHAR(25) NOT NULL,
  status ENUM('waiting', 'serving', 'completed', 'skipped', 'cancelled') NOT NULL DEFAULT 'waiting',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  called_at DATETIME NULL,
  completed_at DATETIME NULL,
  skipped_at DATETIME NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_queue_token_number (service_id, queue_date, token_number),
  KEY idx_queue_service_status_order (service_id, queue_date, status, created_at, id),
  KEY idx_queue_date_status (queue_date, status),
  CONSTRAINT fk_queue_tokens_service
    FOREIGN KEY (service_id) REFERENCES services (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS service_counters (
  service_id INT UNSIGNED NOT NULL,
  counter_date DATE NOT NULL,
  last_token_number INT UNSIGNED NOT NULL DEFAULT 0,
  current_token_id BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (service_id, counter_date),
  KEY idx_service_counters_current_token (current_token_id),
  CONSTRAINT fk_service_counters_service
    FOREIGN KEY (service_id) REFERENCES services (id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_service_counters_current_token
    FOREIGN KEY (current_token_id) REFERENCES queue_tokens (id)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed the services shown by the current frontend. Re-running this schema is safe.
INSERT INTO services (service_name) VALUES
  ('Student Services'),
  ('Accounts'),
  ('Admissions'),
  ('General Enquiry')
ON DUPLICATE KEY UPDATE service_name = VALUES(service_name);

-- This hash was generated with password_hash(); the plain password is not stored here.
INSERT IGNORE INTO admin_users (username, password_hash) VALUES
  ('admin', '$2y$10$EGPrR6IHU4Ewn9bMo82XXuJpnOGuLjmCWIYypfUwbqQt0kpiuPlia');