-- Practical marks exist only in the board exam. In NEET, JEE Main and KCET tests such parts were whole-subject
-- marks entered through the wrong box, so give them their proper name. No marks are changed.
update test_parts p set component = 'theory', label = s.name
from tests t, subjects s
where t.id = p.test_id and s.code = p.subject_code and p.component = 'internal' and p.chapter_id is null and t.exam_code <> 'BOARD';
