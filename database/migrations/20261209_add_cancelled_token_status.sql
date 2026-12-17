ALTER TABLE queue_tokens
  MODIFY COLUMN status ENUM('waiting', 'serving', 'completed', 'skipped', 'cancelled')
  NOT NULL DEFAULT 'waiting';
