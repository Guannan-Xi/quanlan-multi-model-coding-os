# Beginner Guide

Think of this project as a multi-model workflow.

## What it does
- GPT analyzes the task first
- GLM5.2 writes the code
- DeepSeek reviews logic and polishes docs
- Other models add news and domain knowledge

## How to reproduce
### 1. Install Python
Use Python 3.11 or newer.

### 2. Install the project
Run this in the repo folder:
```powershell
.\scripts\bootstrap.ps1
```

### 3. Fill config
Copy `.env.example` to `.env`, then fill API keys and model endpoints.

### 4. Check the setup
```powershell
quanlan doctor
```

### 5. Run a task
```powershell
quanlan run "Build a webpage showing the latest AI news"
```

## One-line flow
**GPT plan → add facts → GLM5.2 code → DeepSeek review → merge**

## No API yet?
The project has a `mock` mode so you can test the workflow first.
