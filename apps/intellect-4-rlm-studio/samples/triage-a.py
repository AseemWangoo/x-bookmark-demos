def median(values):
    values = sorted(values)
    mid = len(values) / 2
    return values[mid]

# median([3, 1, 2]) should be 2, but mid is a float.
