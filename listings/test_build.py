"""python3 listings/test_build.py"""

import unittest

from build import classify, clean_address, clean_name, clean_phone, clean_url, finish, from_osm, names_another_city

PUNE = {"slug": "pune", "name": "Pune", "state": "Maharashtra", "bbox": [73.65, 18.38, 74.08, 18.75], "pincodes": ["41"]}


def item(**over):
    base = {"id": "a" * 8, "name": "Smash Arena", "kind": "venue", "sports": ["badminton"], "address": "", "area": "Pune", "pincode": None, "lat": 18.5, "lng": 73.8,
            "phone": None, "website": None, "hours": None, "source": "overture", "provider": "Meta", "_score": 0.9}
    return {**base, **over}


class Classify(unittest.TestCase):
    def test_keeps_places_to_play(self):
        self.assertEqual(classify("K9 Badminton World", "badminton_court"), (["badminton"], "venue"))
        self.assertEqual(classify("Aces Tennis Academy", "badminton_court"), (["tennis"], "academy"))
        self.assertEqual(classify("Rebounce Cricket and Football Turf", "cricket_ground"), (["cricket", "football"], "venue"))
        self.assertEqual(classify("Champions Table Tennis Academy", "sports_and_recreation"), (["table-tennis"], "academy"))
        self.assertEqual(classify("Nahata Sports Complex", "sport_league"), ([], "venue"))

    def test_drops_everything_else(self):
        for name, category in [
            ("HP World - Deccan Gymkhana", "computer_store"),
            ("Kamdhenu Pickles and Spices", "grocery_store"),
            ("Apram Swimming Pool Construction", "sports_and_recreation"),
            ("Kunte's Chess Academy", "sport_league"),
            ("Swimming Pool", "swimming_pool"),
            ("Ready Flats Behind Balewadi Stadium", "stadium_arena"),
            ("Taj Poolside", "swimming_pool"),
            ("Golden Fitness Club", "sport_or_fitness_facility"),
        ]:
            self.assertIsNone(classify(name, category), name)


class Clean(unittest.TestCase):
    def test_fields(self):
        self.assertEqual(clean_phone("+91 98765 43210"), "+919876543210")
        self.assertEqual(clean_phone("098765 43210"), "+919876543210")
        self.assertIsNone(clean_phone("+9673580803"[:9]))
        self.assertEqual(clean_url("example.com/a"), "https://example.com/a")
        self.assertIsNone(clean_url("javascript:alert(1)"))
        self.assertEqual(clean_address("Baner Road, Pune, Maharashtra 411045", "Pune", "Maharashtra"), "Baner Road")
        self.assertEqual(clean_name("Cricket Hub \U0001F1EE\U0001F1F3"), "Cricket Hub")


class Merge(unittest.TestCase):
    def test_merges_the_same_place(self):
        out = finish([item(), item(id="b" * 8, source="osm", phone="+919876543210", sports=["tennis"], lat=18.5005)])
        self.assertEqual(len(out), 1)
        self.assertEqual((out[0]["phone"], out[0]["sports"], out[0]["source"]), ("+919876543210", ["badminton", "tennis"], "overture"))

    def test_keeps_branches_apart_and_honours_removals(self):
        far = item(id="b" * 8, lat=18.6)
        self.assertEqual(len(finish([item(), far])), 2)
        self.assertEqual(len(finish([item(), far], {"b" * 8})), 1)


class WrongCity(unittest.TestCase):
    def test_drops_places_pinned_in_the_wrong_city(self):
        self.assertTrue(names_another_city("M Chinnaswamy Stadium, Bengaluru", PUNE))
        self.assertFalse(names_another_city("Balewadi Stadium, Pune", PUNE))


class OpenStreetMap(unittest.TestCase):
    def test_reads_an_element(self):
        el = {"type": "way", "id": 42, "center": {"lat": 18.5, "lon": 73.8}, "tags": {"leisure": "pitch", "name": "Baner Turf", "sport": "soccer;cricket", "addr:postcode": "411045"}}
        out = from_osm(el, PUNE)
        self.assertEqual((out["id"], out["sports"], out["pincode"]), ("osm-w42", ["cricket", "football"], "411045"))
        self.assertIsNone(from_osm({**el, "tags": {"leisure": "pitch", "name": "City Skate Park", "sport": "skateboard"}}, PUNE))
        self.assertIsNone(from_osm({**el, "tags": {"leisure": "pitch", "sport": "tennis", "name": "Tennis Court 1"}}, PUNE))
        self.assertIsNotNone(from_osm({**el, "tags": {"leisure": "stadium", "sport": "cricket", "name": "L.B. Stadium"}}, PUNE))
        self.assertIsNone(from_osm({**el, "tags": {"leisure": "swimming_pool", "name": "Green Meadows Pool"}}, PUNE))
        self.assertEqual(from_osm({**el, "tags": {"leisure": "swimming_pool", "name": "PCMC Swimming Pool"}}, PUNE)["sports"], ["swimming"])
        self.assertIsNone(from_osm({**el, "tags": {"leisure": "pitch", "name": "Kabaddi Arena", "sport": "kabaddi"}}, PUNE))


if __name__ == "__main__":
    unittest.main()
