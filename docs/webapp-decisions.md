# Decisions During the Implementation of the Web App

Choices that [design-webapp.md](design-webapp.md) and the requirements left open, made while building. Each one can
change later. "Cost to change" says how much work that is.

## Decks and templates

### 1. File names of releases stay without accents

`language_names.csv` had "Franzosisch", "Aleman" and "Ingles", because the names were also used for file names. The
cards need "Französisch". Now the CSV file has the correct names and `get_apkg_filename` removes the accents. The card
labels and the file names of releases do not change.

*Cost to change:* small.
