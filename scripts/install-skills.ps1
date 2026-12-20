# EvoDrive — dış skill kurulumu (Windows PowerShell)
# Kullanım (repo kökünde):  powershell -ExecutionPolicy Bypass -File scripts\install-skills.ps1 -Phase 0
# -Phase: hangi fazın skill'leri kurulsun (0, 2, 4, 5, 6, 7, 8). Kurmadan önce her skill'in SKILL.md'sini oku (SKILLS.md §2).

param([Parameter(Mandatory=$true)][int]$Phase)

$ErrorActionPreference = "Stop"
$kd = "K-Dense-AI/scientific-agent-skills"

function Add-Skill($repo, $skill) {
  Write-Host "==> $repo :: $skill"
  npx -y skills add $repo --skill $skill -a antigravity
}

switch ($Phase) {
  0 {
    Write-Host "Superpowers (Antigravity eklentisi):"
    agy plugin install https://github.com/obra/superpowers
  }
  2 {
    Add-Skill "https://github.com/pixijs/pixijs-skills" "pixijs"
    Add-Skill $kd "statistical-analysis"
    Add-Skill $kd "scientific-visualization"
  }
  4 { Add-Skill $kd "pymoo" }
  5 { Add-Skill $kd "scikit-survival" }
  6 { Add-Skill $kd "torch-geometric" }
  7 {
    Add-Skill "gamedev-skills/awesome-gamedev-agent-skills" "camera-systems"
    Add-Skill "gamedev-skills/awesome-gamedev-agent-skills" "performance-optimization"
  }
  8 { Add-Skill $kd "stable-baselines3" }
  default { Write-Host "Bu faz için ek dış skill yok." }
}

Write-Host "Kurulanlar .agents/skills/ altında. git diff ile gözden geçir ve commit et."
