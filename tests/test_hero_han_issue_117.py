"""Issue #117: chữ Hán và chiến pháp truyền thừa công khai của Chu Tuấn, Chu Hằng, Gia Cát Cảnh.

Đọc `data/heroes-dict.json` đã publish. Dữ liệu cũ (朱恆, 諸葛璟, Chu Tuấn kế thừa 千里馳援) làm test này thất bại.
"""

import json
import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]

# hanViet/viet giữ đúng chữ client VN. Tên chính và inheritTacticCn khớp catalog chiến pháp SGSDeck.
# Bốn cách viết cũ giữ trong aliases để tìm kiếm vẫn ra tướng.
EXPECTED = {
    "hero:chu-tuan": {
        "chinese": "朱儁",
        "hanViet": "Chu Tuấn",
        "viet": "Chu Tuấn",
        "aliases": ["朱儁"],
        "inheritTacticCn": "聲東擊西",
        "inheritTacticId": "tactic:thanh-dong-kich-tay",
        "selfTacticId": "tactic:tran-ap-khan-vang",
        "searchAliases": [],
    },
    "hero:chu-hang": {
        "chinese": "朱桓",
        "hanViet": "Chu Hằng",
        "viet": "Chu Hằng",
        "aliases": ["朱桓", "朱恆", "朱恒", "Chu Hoàn"],
        "inheritTacticCn": "千里馳援",
        "inheritTacticId": "tactic:thien-ly-tri-vien",
        "selfTacticId": "tactic:thien-ly-tri-vien",
        "searchAliases": ["朱恆", "朱恒"],
    },
    "hero:gia-cat-canh": {
        "chinese": "諸葛瑾",
        "hanViet": "Gia Cát Cảnh",
        "viet": "Gia Cát Cảnh",
        "aliases": ["諸葛瑾", "诸葛瑾", "諸葛璟", "诸葛璟", "Gia Cát Cẩn"],
        "inheritTacticCn": "養兵千日",
        "inheritTacticId": "tactic:duong-binh-thien-nhat",
        "selfTacticId": "tactic:duong-binh-thien-nhat",
        "searchAliases": ["諸葛璟", "诸葛璟"],
    },
}


class HeroHanIssue117Test(unittest.TestCase):
    def test_published_han_and_inherited_tactic_match_tactic_catalog(self):
        heroes = json.loads((ROOT / "data" / "heroes-dict.json").read_bytes())
        tactics = json.loads((ROOT / "data" / "tactics.json").read_bytes())
        by_id = {row["id"]: row for row in heroes}
        tactic_by_id = {row["id"]: row for row in tactics}
        for owner, expected in EXPECTED.items():
            with self.subTest(owner=owner):
                row = by_id[owner]
                self.assertEqual(row["chinese"], expected["chinese"])
                self.assertEqual(row["hanViet"], expected["hanViet"])
                self.assertEqual(row["viet"], expected["viet"])
                self.assertEqual(row["aliases"], expected["aliases"])
                self.assertEqual(row["inheritTacticCn"], expected["inheritTacticCn"])
                lookup = row["lookup"]
                self.assertEqual(lookup["inheritTacticId"], expected["inheritTacticId"])
                self.assertEqual(lookup["selfTacticId"], expected["selfTacticId"])
                tactic = tactic_by_id[expected["inheritTacticId"]]
                self.assertEqual(tactic["chinese"], expected["inheritTacticCn"])
                self.assertIn(owner, tactic["lookup"]["inheritedFromIds"])
                for spelling in expected["searchAliases"]:
                    self.assertIn(spelling, row["aliases"])
                    self.assertNotEqual(row["chinese"], spelling)
