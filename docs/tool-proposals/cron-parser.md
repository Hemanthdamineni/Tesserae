# cron-parser
## Job
Explain a five-field cron expression in plain English: the next run times, and what each field means.
## Demand
Checking a CI schedule, a crontab line or a Kubernetes CronJob before shipping it is a daily question; "cron expression meaning" and "cron next run" are among the most searched developer queries, and reading `*/15 9-17 * * 1-5` by eye is error-prone.
## Overlap
Date-diff and date-convert work on single timestamps and never parse recurrence rules. Nothing in the catalogue explains a cron line or lists its upcoming runs.
## Test
src/tools/datetime/cron-parser.test.ts — known expressions, step/range/list fields, the next-run list and invalid input.
