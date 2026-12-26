-- ITEM-7 D-05 存量回填:doc 条目内部路径 content.md → <条目名>.md(幂等:仅回填仍为约定名的 doc 行)
UPDATE file
SET path = entry.name || '.md'
FROM entry
WHERE file.entry_id = entry.id
  AND entry.type = 'doc'
  AND file.path = 'content.md';
