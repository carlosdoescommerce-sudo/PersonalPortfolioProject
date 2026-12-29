// Built from detections/sigma by analysis/verify_sigma.py. Do not edit by hand.
(function (root) {
  const rules = [
    {
      "name": "double-extension-shortcut",
      "text": "title: Runnable File Disguised As A Document\nid: 7df991fd-bf34-5f85-abd1-fd8c133f6557\nstatus: experimental\ndescription: A file was saved with a document extension in front of its real one, such as .pdf.lnk. Windows hides the real ending, so it looks like a document.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.stealth\n    - attack.t1036.007\nlogsource:\n    category: file_event\n    product: windows\ndetection:\n    selection:\n        TargetFilename|re: '(?i)\\.(pdf|docx?|xlsx?|pptx?|txt)\\s*\\.(lnk|url|hta|js|vbs|scr)$'\n    condition: selection\nfalsepositives:\n    - None known. Programs do not name files this way\nlevel: high\n",
      "rule": {
        "title": "Runnable File Disguised As A Document",
        "id": "7df991fd-bf34-5f85-abd1-fd8c133f6557",
        "status": "experimental",
        "description": "A file was saved with a document extension in front of its real one, such as .pdf.lnk. Windows hides the real ending, so it looks like a document.",
        "author": "Carlos Gomez",
        "date": "",
        "tags": [
          "attack.stealth",
          "attack.t1036.007"
        ],
        "logsource": {
          "category": "file_event",
          "product": "windows"
        },
        "detection": {
          "selection": {
            "TargetFilename|re": "(?i)\\.(pdf|docx?|xlsx?|pptx?|txt)\\s*\\.(lnk|url|hta|js|vbs|scr)$"
          },
          "condition": "selection"
        },
        "falsepositives": [
          "None known. Programs do not name files this way"
        ],
        "level": "high"
      },
      "kql": "DeviceFileEvents\n| where FolderPath matches regex \"(?i)\\\\.(pdf|docx?|xlsx?|pptx?|txt)\\\\s*\\\\.(lnk|url|hta|js|vbs|scr)$\""
    },
    {
      "name": "any-encoded-powershell",
      "text": "title: Any Encoded PowerShell\nid: 091bb2c5-ef66-5266-87cd-7a23f78a3746\nstatus: test\ndescription: First draft, kept to show why it was replaced. It matches every encoded command, including the inventory agent on each PC.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.execution\n    - attack.t1059.001\nlogsource:\n    category: process_creation\n    product: windows\ndetection:\n    selection:\n        Image|endswith: '\\powershell.exe'\n        CommandLine|contains: '-EncodedCommand'\n    condition: selection\nfalsepositives:\n    - Inventory and management agents\nlevel: low\n",
      "rule": {
        "title": "Any Encoded PowerShell",
        "id": "091bb2c5-ef66-5266-87cd-7a23f78a3746",
        "status": "test",
        "description": "First draft, kept to show why it was replaced. It matches every encoded command, including the inventory agent on each PC.",
        "author": "Carlos Gomez",
        "date": "",
        "tags": [
          "attack.execution",
          "attack.t1059.001"
        ],
        "logsource": {
          "category": "process_creation",
          "product": "windows"
        },
        "detection": {
          "selection": {
            "Image|endswith": "\\powershell.exe",
            "CommandLine|contains": "-EncodedCommand"
          },
          "condition": "selection"
        },
        "falsepositives": [
          "Inventory and management agents"
        ],
        "level": "low"
      },
      "kql": "DeviceProcessEvents\n| where FolderPath endswith \"\\\\powershell.exe\" and ProcessCommandLine contains \"-EncodedCommand\""
    },
    {
      "name": "hidden-encoded-powershell",
      "text": "title: Hidden Or Encoded PowerShell Started From The Desktop\nid: 83bf5cae-3bee-56e6-a569-3bb04618b263\nstatus: experimental\ndescription: A user opened something that started PowerShell with no window or with an encoded command. Shortcut files made to look like documents work this way.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.execution\n    - attack.t1059.001\n    - attack.t1204.002\nlogsource:\n    category: process_creation\n    product: windows\ndetection:\n    selection_parent:\n        ParentImage|endswith: '\\explorer.exe'\n    selection_shell:\n        - Image|endswith:\n              - '\\powershell.exe'\n              - '\\pwsh.exe'\n        - OriginalFileName:\n              - 'PowerShell.EXE'\n              - 'pwsh.dll'\n    selection_hidden:\n        CommandLine|re: '(?i)\\s[-/]w[a-z]*\\s+(hidden|1)\\b'\n    selection_encoded:\n        CommandLine|re: '(?i)\\s[-/]e(c|n[a-z]*)?\\s+[a-z0-9+/=]{16,}'\n    condition: selection_parent and selection_shell and (selection_hidden or selection_encoded)\nfalsepositives:\n    - Administrators who start hidden scripts from desktop shortcuts\nlevel: high\n",
      "rule": {
        "title": "Hidden Or Encoded PowerShell Started From The Desktop",
        "id": "83bf5cae-3bee-56e6-a569-3bb04618b263",
        "status": "experimental",
        "description": "A user opened something that started PowerShell with no window or with an encoded command. Shortcut files made to look like documents work this way.",
        "author": "Carlos Gomez",
        "date": "",
        "tags": [
          "attack.execution",
          "attack.t1059.001",
          "attack.t1204.002"
        ],
        "logsource": {
          "category": "process_creation",
          "product": "windows"
        },
        "detection": {
          "selection_parent": {
            "ParentImage|endswith": "\\explorer.exe"
          },
          "selection_shell": [
            {
              "Image|endswith": [
                "\\powershell.exe",
                "\\pwsh.exe"
              ]
            },
            {
              "OriginalFileName": [
                "PowerShell.EXE",
                "pwsh.dll"
              ]
            }
          ],
          "selection_hidden": {
            "CommandLine|re": "(?i)\\s[-/]w[a-z]*\\s+(hidden|1)\\b"
          },
          "selection_encoded": {
            "CommandLine|re": "(?i)\\s[-/]e(c|n[a-z]*)?\\s+[a-z0-9+/=]{16,}"
          },
          "condition": "selection_parent and selection_shell and (selection_hidden or selection_encoded)"
        },
        "falsepositives": [
          "Administrators who start hidden scripts from desktop shortcuts"
        ],
        "level": "high"
      },
      "kql": "DeviceProcessEvents\n| where InitiatingProcessFolderPath endswith \"\\\\explorer.exe\" and ((FolderPath endswith \"\\\\powershell.exe\" or FolderPath endswith \"\\\\pwsh.exe\") or (ProcessVersionInfoOriginalFileName in~ (\"PowerShell.EXE\", \"pwsh.dll\"))) and (ProcessCommandLine matches regex \"(?i)\\\\s[-/]w[a-z]*\\\\s+(hidden|1)\\\\b\" or ProcessCommandLine matches regex \"(?i)\\\\s[-/]e(c|n[a-z]*)?\\\\s+[a-z0-9+/=]{16,}\")"
    },
    {
      "name": "task-from-user-folder",
      "text": "title: Scheduled Task Runs A Script From A User Folder\nid: 703f0e40-178c-518d-9726-1d5ff77958d5\nstatus: experimental\ndescription: A new scheduled task points at a script under AppData. Programs rarely install tasks there, and any user can write to it.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.persistence\n    - attack.t1053.005\nlogsource:\n    category: process_creation\n    product: windows\ndetection:\n    selection_tool:\n        Image|endswith: '\\schtasks.exe'\n        CommandLine|contains|all:\n            - '/Create'\n            - '\\AppData\\'\n    selection_script:\n        CommandLine|contains:\n            - '.ps1'\n            - '.vbs'\n            - '.js'\n    condition: selection_tool and selection_script\nfalsepositives:\n    - Software that installs for one user and updates itself with a script\nlevel: high\n",
      "rule": {
        "title": "Scheduled Task Runs A Script From A User Folder",
        "id": "703f0e40-178c-518d-9726-1d5ff77958d5",
        "status": "experimental",
        "description": "A new scheduled task points at a script under AppData. Programs rarely install tasks there, and any user can write to it.",
        "author": "Carlos Gomez",
        "date": "",
        "tags": [
          "attack.persistence",
          "attack.t1053.005"
        ],
        "logsource": {
          "category": "process_creation",
          "product": "windows"
        },
        "detection": {
          "selection_tool": {
            "Image|endswith": "\\schtasks.exe",
            "CommandLine|contains|all": [
              "/Create",
              "\\AppData\\"
            ]
          },
          "selection_script": {
            "CommandLine|contains": [
              ".ps1",
              ".vbs",
              ".js"
            ]
          },
          "condition": "selection_tool and selection_script"
        },
        "falsepositives": [
          "Software that installs for one user and updates itself with a script"
        ],
        "level": "high"
      },
      "kql": "DeviceProcessEvents\n| where (FolderPath endswith \"\\\\schtasks.exe\" and (ProcessCommandLine contains \"/Create\" and ProcessCommandLine contains \"\\\\AppData\\\\\")) and (ProcessCommandLine contains \".ps1\" or ProcessCommandLine contains \".vbs\" or ProcessCommandLine contains \".js\")"
    },
    {
      "name": "task-registered-user-script",
      "text": "title: Scheduled Task Registered To Run A User Folder Script\nid: bef6d9c5-d3df-544c-9792-3b5d16515693\nstatus: experimental\ndescription: Windows logged a new task that starts a script from AppData. This works however the task was made, including from PowerShell with no schtasks.exe.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.persistence\n    - attack.t1053.005\nlogsource:\n    product: windows\n    service: security\ndetection:\n    selection:\n        EventID: 4698\n        TaskContent|contains|all:\n            - '\\AppData\\'\n            - '.ps1'\n    condition: selection\nfalsepositives:\n    - Software that installs for one user and updates itself with a script\nlevel: high\n",
      "rule": {
        "title": "Scheduled Task Registered To Run A User Folder Script",
        "id": "bef6d9c5-d3df-544c-9792-3b5d16515693",
        "status": "experimental",
        "description": "Windows logged a new task that starts a script from AppData. This works however the task was made, including from PowerShell with no schtasks.exe.",
        "author": "Carlos Gomez",
        "date": "",
        "tags": [
          "attack.persistence",
          "attack.t1053.005"
        ],
        "logsource": {
          "product": "windows",
          "service": "security"
        },
        "detection": {
          "selection": {
            "EventID": 4698,
            "TaskContent|contains|all": [
              "\\AppData\\",
              ".ps1"
            ]
          },
          "condition": "selection"
        },
        "falsepositives": [
          "Software that installs for one user and updates itself with a script"
        ],
        "level": "high"
      },
      "kql": ""
    },
    {
      "name": "powershell-dns-outside",
      "text": "title: PowerShell Looks Up An Outside Domain\nid: 5f29775a-ecd3-584b-af52-570f7a409f93\nstatus: experimental\ndescription: PowerShell asked DNS for a name outside the company. The packet capture shows the lookups. This rule shows which program made them.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.command-and-control\n    - attack.t1071.004\nlogsource:\n    category: dns_query\n    product: windows\ndetection:\n    selection:\n        Image|endswith:\n            - '\\powershell.exe'\n            - '\\pwsh.exe'\n    filter_company:\n        QueryName|endswith: '.redriver.example'\n    condition: selection and not filter_company\nfalsepositives:\n    - Scripts that download modules or updates\nlevel: medium\n",
      "rule": {
        "title": "PowerShell Looks Up An Outside Domain",
        "id": "5f29775a-ecd3-584b-af52-570f7a409f93",
        "status": "experimental",
        "description": "PowerShell asked DNS for a name outside the company. The packet capture shows the lookups. This rule shows which program made them.",
        "author": "Carlos Gomez",
        "date": "",
        "tags": [
          "attack.command-and-control",
          "attack.t1071.004"
        ],
        "logsource": {
          "category": "dns_query",
          "product": "windows"
        },
        "detection": {
          "selection": {
            "Image|endswith": [
              "\\powershell.exe",
              "\\pwsh.exe"
            ]
          },
          "filter_company": {
            "QueryName|endswith": ".redriver.example"
          },
          "condition": "selection and not filter_company"
        },
        "falsepositives": [
          "Scripts that download modules or updates"
        ],
        "level": "medium"
      },
      "kql": ""
    }
  ];
  if (typeof module !== "undefined" && module.exports) module.exports = rules; else root.SIGMA_RULES = rules;
})(typeof self !== "undefined" ? self : this);
