### Changed
- **`facet ci-verify` writes no file unless asked.** It left `facetkit-report.json` in the project after every run, and the security scan of the next run counted it as a changed file. `--out FILE` writes it. The GitHub Action passes `--out` itself, so its artifact stays; a CI script of your own that reads the file needs `--out facetkit-report.json`.
