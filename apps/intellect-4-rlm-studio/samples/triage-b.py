def load_counts(path):
    counts = {}
    with open(path) as handle:
        for line in handle:
            name, raw = line.split(",")
            counts[name] = int(raw)
    return counts

# Crashes on a trailing newline because split expects two fields.
