# Beginner Guide

This strategy is a simple division of labor across models:

- **GPT**: figures out what you want
- **GLM5.2**: writes the code
- **DeepSeek**: checks logic and polishes docs
- **Other models**: add news, facts, and domain knowledge

## How to use it
### Case 1: Normal coding
Examples:
- build a login page
- fix a bug
- refactor a module

Flow: GPT → GLM5.2 → DeepSeek

### Case 2: Coding + news/external knowledge
Examples:
- build a page showing the latest AI news
- generate a form based on recent policy

Flow: GPT → external info → GLM5.2 → DeepSeek

### Case 3: Documentation
If you are writing a spec, guide, or summary, let DeepSeek polish and review the logic.

## One-line rule
**Think first, add facts, write code, review, then merge.**

## Notes
- Mark uncertain information clearly
- News needs timestamps
- Do not let one model do everything alone
