// Built from detections/sigma by analysis/verify_sigma.py. Do not edit by hand.
(function (root) {
  const rules = [
    {
      "name": "double-extension-shortcut",
      "text": "title: Shortcut File Disguised As A Document\nid: 7df991fd-bf34-5f85-abd1-fd8c133f6557\nstatus: experimental\ndescription: A shortcut was saved with a document extension in front of .lnk. Windows hides the real ending, so it looks like a PDF.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.defense-evasion\n    - attack.t1036.007\nlogsource:\n    category: file_event\n    product: windows\ndetection:\n    selection:\n        TargetFilename|re: '(?i)\\.(pdf|docx|xlsx|pptx|txt)\\.lnk$'\n    condition: selection\nfalsepositives:\n    - None known. Windows does not name its own shortcuts this way in synced folders\nlevel: high\n",
      "rule": {
        "title": "Shortcut File Disguised As A Document",
        "id": "7df991fd-bf34-5f85-abd1-fd8c133f6557",
        "status": "experimental",
        "description": "A shortcut was saved with a document extension in front of .lnk. Windows hides the real ending, so it looks like a PDF.",
        "author": "Carlos Gomez",
        "date": "",
        "tags": [
          "attack.defense-evasion",
          "attack.t1036.007"
        ],
        "logsource": {
          "category": "file_event",
          "product": "windows"
        },
        "detection": {
          "selection": {
            "TargetFilename|re": "(?i)\\.(pdf|docx|xlsx|pptx|txt)\\.lnk$"
          },
          "condition": "selection"
        },
        "falsepositives": [
          "None known. Windows does not name its own shortcuts this way in synced folders"
        ],
        "level": "high"
      },
      "kql": "DeviceFileEvents\n| where FolderPath matches regex \"(?i)\\\\.(pdf|docx|xlsx|pptx|txt)\\\\.lnk$\""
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
      "text": "title: Hidden Encoded PowerShell Started From The Desktop\nid: 83bf5cae-3bee-56e6-a569-3bb04618b263\nstatus: experimental\ndescription: A user double-clicked something that started PowerShell with no window and an encoded command. Shortcut files made to look like documents work this way.\nauthor: Carlos Gomez\ndate: 2026-12-29\ntags:\n    - attack.execution\n    - attack.t1059.001\n    - attack.t1204.002\nlogsource:\n    category: process_creation\n    product: windows\ndetection:\n    selection_parent:\n        ParentImage|endswith: '\\explorer.exe'\n    selection_shell:\n        Image|endswith:\n            - '\\powershell.exe'\n            - '\\pwsh.exe'\n    selection_hidden:\n        CommandLine|contains:\n            - '-WindowStyle Hidden'\n            - '-w hidden'\n    selection_encoded:\n        CommandLine|contains:\n            - '-EncodedCommand'\n            - '-enc '\n    condition: all of selection_*\nfalsepositives:\n    - Administrators who start hidden scripts from desktop shortcuts\nlevel: high\n",
      "rule": {
        "title": "Hidden Encoded PowerShell Started From The Desktop",
        "id": "83bf5cae-3bee-56e6-a569-3bb04618b263",
        "status": "experimental",
        "description": "A user double-clicked something that started PowerShell with no window and an encoded command. Shortcut files made to look like documents work this way.",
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
          "selection_shell": {
            "Image|endswith": [
              "\\powershell.exe",
              "\\pwsh.exe"
            ]
          },
          "selection_hidden": {
            "CommandLine|contains": [
              "-WindowStyle Hidden",
              "-w hidden"
            ]
          },
          "selection_encoded": {
            "CommandLine|contains": [
              "-EncodedCommand",
              "-enc "
            ]
          },
          "condition": "all of selection_*"
        },
        "falsepositives": [
          "Administrators who start hidden scripts from desktop shortcuts"
        ],
        "level": "high"
      },
      "kql": "DeviceProcessEvents\n| where InitiatingProcessFolderPath endswith \"\\\\explorer.exe\" and (FolderPath endswith \"\\\\powershell.exe\" or FolderPath endswith \"\\\\pwsh.exe\") and (ProcessCommandLine contains \"-WindowStyle Hidden\" or ProcessCommandLine contains \"-w hidden\") and (ProcessCommandLine contains \"-EncodedCommand\" or ProcessCommandLine contains \"-enc \")"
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
