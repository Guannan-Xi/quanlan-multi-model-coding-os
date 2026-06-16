$ErrorActionPreference = "Continue"
$ScriptDir = Join-Path $HOME ".codex\scripts"

Write-Host "== Skills =="
foreach($s in 'quanlan-multi-model-coding-os','gpt55-headroom-glm-workforce','resource-budget-manager','skill-optimizer-control-plane','quanlan-command-runner','feishu-model-mirror-source'){
  $p = Join-Path $HOME ".codex\skills\$s\SKILL.md"
  if(Test-Path $p){ Write-Host "OK  $s" } else { Write-Host "MISS $s" }
}

Write-Host "`n== Environment =="
foreach($n in 'GLM_API_KEY','GLM_BASE_URL','GLM_MODEL','KNOWLEDGE_MODEL_KEY','KNOWLEDGE_MODEL_BASE_URL','KNOWLEDGE_MODEL_ID','SEARCH_MODEL_KEY','SEARCH_MODEL_BASE_URL','SEARCH_MODEL_ID','POLISH_MODEL_KEY','POLISH_MODEL_BASE_URL','POLISH_MODEL_ID'){
  $v=[Environment]::GetEnvironmentVariable($n,'User')
  if($v){ if($n -match 'KEY'){ Write-Host "OK  $n=set" } else { Write-Host "OK  $n=$v" } } else { Write-Host "MISS $n" }
}

Write-Host "`n== Helper templates =="
python (Join-Path $ScriptDir "glm-module-worker.py") --template | Select-Object -First 4
python (Join-Path $ScriptDir "model-consultant.py") --role knowledge --template | Select-Object -First 4
python (Join-Path $ScriptDir "model-consultant.py") --role search --template | Select-Object -First 4
python (Join-Path $ScriptDir "model-consultant.py") --role polish --template | Select-Object -First 4

Write-Host "`n== QuanLan runner =="
$Runner = Join-Path $HOME ".codex\tools\quanlan-runner\qlrun.py"
if(Test-Path $Runner){
  Write-Host "OK  qlrun.py"
  python $Runner route-check
} else {
  Write-Host "MISS qlrun.py"
}

Write-Host "`nVerification complete. For live API tests, create a small prompt and run the helper commands in README.md."

