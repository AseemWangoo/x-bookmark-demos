def window_sums(values, width):
    out = []
    for i in range(len(values) - width):
        out.append(sum(values[i : i + width]))
    return out

# Off-by-one: the last full window is skipped.
