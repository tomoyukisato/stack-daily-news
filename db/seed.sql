insert or ignore into articles (url_hash, url, title, source, channel, published_at, summary, key_points, why_important, created_at) values
('seed-1','https://example.com/seed-1','サンプル: 新日本プロレスの大会結果','Sample','wrestling',strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day'),'サンプルデータの要約です。','["要点A","要点B"]','動作確認用のサンプルです。',strftime('%Y-%m-%dT%H:%M:%fZ','now')),
('seed-2','https://example.com/seed-2','サンプル: AI開発ツールの新機能','Sample','ai-dev',strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 day'),'サンプルデータの要約です。','["要点C"]','動作確認用のサンプルです。',strftime('%Y-%m-%dT%H:%M:%fZ','now')),
('seed-3','https://example.com/seed-3','サンプル: 決済APIの仕様変更','Sample','other',strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 day'),'サンプルデータの要約です。','["要点D","要点E","要点F"]','動作確認用のサンプルです。',strftime('%Y-%m-%dT%H:%M:%fZ','now'));
