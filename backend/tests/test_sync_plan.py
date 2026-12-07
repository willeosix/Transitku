import unittest

from sync_plan import changed_fields, plan_upsert


def stop_key(s):
    return (s["corridor"], s["toward"], s["name"])


class PlanUpsert(unittest.TestCase):
    def test_matching_record_is_updated_not_recreated(self):
        existing = [{"id": "a1", "corridor": "c", "toward": "X", "name": "Dago", "sequence": 1}]
        desired = [{"corridor": "c", "toward": "X", "name": "Dago", "sequence": 2}]
        updates, creates, deletes = plan_upsert(existing, desired, stop_key)
        self.assertEqual(updates, [(existing[0], desired[0])])
        self.assertEqual(creates, [])
        self.assertEqual(deletes, [])

    def test_new_record_is_created_and_missing_record_is_deleted(self):
        existing = [{"id": "a1", "corridor": "c", "toward": "X", "name": "Lama"}]
        desired = [{"corridor": "c", "toward": "X", "name": "Baru"}]
        updates, creates, deletes = plan_upsert(existing, desired, stop_key)
        self.assertEqual(updates, [])
        self.assertEqual(creates, desired)
        self.assertEqual(deletes, existing)

    def test_same_name_in_other_direction_is_a_different_stop(self):
        existing = [{"id": "a1", "corridor": "c", "toward": "X", "name": "Dago"}]
        desired = [{"corridor": "c", "toward": "Y", "name": "Dago"}]
        updates, creates, deletes = plan_upsert(existing, desired, stop_key)
        self.assertEqual(updates, [])
        self.assertEqual(len(creates), 1)
        self.assertEqual(len(deletes), 1)

    def test_duplicate_names_pair_up_in_order(self):
        existing = [
            {"id": "a1", "corridor": "c", "toward": "X", "name": "Loop"},
            {"id": "a2", "corridor": "c", "toward": "X", "name": "Loop"},
        ]
        desired = [
            {"corridor": "c", "toward": "X", "name": "Loop", "sequence": 1},
            {"corridor": "c", "toward": "X", "name": "Loop", "sequence": 9},
        ]
        updates, creates, deletes = plan_upsert(existing, desired, stop_key)
        self.assertEqual([(u[0]["id"], u[1]["sequence"]) for u in updates], [("a1", 1), ("a2", 9)])
        self.assertEqual(creates, [])
        self.assertEqual(deletes, [])

    def test_extra_duplicate_is_deleted(self):
        existing = [
            {"id": "a1", "corridor": "c", "toward": "X", "name": "Loop"},
            {"id": "a2", "corridor": "c", "toward": "X", "name": "Loop"},
        ]
        desired = [{"corridor": "c", "toward": "X", "name": "Loop"}]
        _, _, deletes = plan_upsert(existing, desired, stop_key)
        self.assertEqual([d["id"] for d in deletes], ["a2"])


class ChangedFields(unittest.TestCase):
    def test_only_different_values_are_returned(self):
        self.assertEqual(changed_fields({"a": 1, "b": 2}, {"a": 1, "b": 3}), {"b": 3})

    def test_equal_record_gives_empty_dict(self):
        self.assertEqual(changed_fields({"a": 1, "id": "x"}, {"a": 1}), {})


if __name__ == "__main__":
    unittest.main()
