### Changed
- **`facet canary run` ends with exit 1 when the tests missed a planted defect**, as `facet mutate` does. It ended with 0 whatever the tests noticed, so a script could not tell. The result is recorded as before.
