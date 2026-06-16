# QuanLan® Multi-Model Coding OS

## Goal
Split mixed coding tasks into five stages: main reasoning, external enrichment, code implementation, logic review, and final merge.

## Role Split
- **GPT**: requirement analysis lead
- **GLM5.2**: coding lead
- **DeepSeek**: architecture review + document polishing
- **Other models**: news, domain knowledge, and cross-validation

## Core Principles
1. GPT defines the main structure first.
2. External facts are added separately.
3. GLM5.2 does the implementation.
4. DeepSeek reviews the logic.
5. Conflicting information is kept separate before merge.

## Workflow
1. **Identify the task**: coding, news, domain knowledge, or docs.
2. **Main analysis**: GPT outputs goal, constraints, and boundaries.
3. **External enrichment**: collect facts, sources, timestamps, and confidence.
4. **Implementation**: GLM5.2 writes the core code.
5. **Review**: DeepSeek checks structure and polishes docs.
6. **Merge**: combine results and label uncertainty.

## Reproducibility
- Install Python 3.11+
- Run `scripts/bootstrap.ps1`
- Copy `.env.example` to `.env`
- Set API keys and base URLs
- Run `quanlan doctor`

## Fallback Rules
- Mark uncertain facts as "to be verified".
- If external info is missing, ship a working skeleton first.
- Review code and docs separately.
- If any step fails, return to GPT for re-analysis.
