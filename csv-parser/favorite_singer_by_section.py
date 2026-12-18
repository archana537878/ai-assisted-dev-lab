import csv
from collections import Counter, defaultdict
from pathlib import Path


CSV_PATH = Path(__file__).with_name("Class survey.csv")
SECTION_COLUMN = "Section"
SINGER_COLUMN = "Favourite singer"


def load_votes(path=CSV_PATH):
    """Return singer vote counts and display names, grouped by section."""
    votes_by_section = defaultdict(Counter)
    display_names = {}

    with path.open(newline="", encoding="utf-8-sig") as csv_file:
        reader = csv.DictReader(csv_file)
        if reader.fieldnames is None:
            raise ValueError(f"{path} does not contain a CSV header.")

        missing_columns = {
            SECTION_COLUMN,
            SINGER_COLUMN,
        }.difference(reader.fieldnames)
        if missing_columns:
            missing = ", ".join(sorted(missing_columns))
            raise ValueError(f"{path} is missing required column(s): {missing}")

        for row in reader:
            section = row[SECTION_COLUMN].strip() or "(no section)"
            singer = row[SINGER_COLUMN].strip()
            if not singer:
                continue

            normalized_singer = singer.casefold()
            votes_by_section[section][normalized_singer] += 1
            display_names.setdefault((section, normalized_singer), singer)

    return votes_by_section, display_names


def section_sort_key(section):
    if section.isdecimal():
        return 0, int(section)
    return 1, section.casefold()


def main():
    votes_by_section, display_names = load_votes()

    for section in sorted(votes_by_section, key=section_sort_key):
        counts = votes_by_section[section]
        total_votes = sum(counts.values())
        highest_count = max(counts.values())
        top_singers = sorted(
            singer for singer, count in counts.items() if count == highest_count
        )
        top_names = [
            display_names[(section, singer)] for singer in top_singers
        ]

        print(f"Section {section} ({total_votes} nonblank votes)")
        if len(top_names) > 1:
            print(
                f"  Tie for most votes: {', '.join(top_names)} "
                f"({highest_count} votes each; no single majority)"
            )
        else:
            singer = top_names[0]
            if highest_count > total_votes / 2:
                print(f"  Majority favorite: {singer} ({highest_count}/{total_votes})")
            else:
                print(
                    f"  Most-voted singer: {singer} "
                    f"({highest_count}/{total_votes}; not a majority)"
                )

        print("  Vote counts:")
        for normalized_singer, count in sorted(
            counts.items(),
            key=lambda item: (
                -item[1],
                display_names[(section, item[0])].casefold(),
            ),
        ):
            print(f"    {display_names[(section, normalized_singer)]}: {count}")


if __name__ == "__main__":
    main()
