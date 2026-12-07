"""Pure helpers to sync records in place, so record ids stay the same between syncs.

Partners and crowd reports keep stop and vehicle ids, so a sync updates matching records
instead of deleting and recreating them.
"""


def _keyed(records, key_fn):
    # Two records can share a key (a direction may pass a shelter with the same name twice),
    # so each one also gets its occurrence number, in list order.
    keyed = {}
    counts = {}
    for record in records:
        key = key_fn(record)
        n = counts.get(key, 0)
        counts[key] = n + 1
        keyed[(key, n)] = record
    return keyed


def plan_upsert(existing, desired, key_fn):
    """Matches existing records to desired ones by key.

    Returns (updates, creates, deletes):
    - updates: list of (existing_record, desired_record) pairs with the same key;
    - creates: desired records with no existing match;
    - deletes: existing records with no desired match.
    Both lists must be in a stable order (for stops: by sequence) for duplicates to pair up.
    """
    old = _keyed(existing, key_fn)
    new = _keyed(desired, key_fn)
    updates = [(old[k], new[k]) for k in new if k in old]
    creates = [new[k] for k in new if k not in old]
    deletes = [old[k] for k in old if k not in new]
    return updates, creates, deletes


def changed_fields(existing, desired):
    """Returns the fields of desired whose value differs from existing (empty dict when equal)."""
    return {name: value for name, value in desired.items() if existing.get(name) != value}
