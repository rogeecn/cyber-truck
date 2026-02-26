一条命令:
/run ACUTE_0DAY_BLOCK POSITIVE corp-app-gateway-01
/run ACUTE_0DAY_PENDING_APPROVAL POSITIVE dmz-web-02 AUTO
/run SYSTEM_VULN_CHECK NEGATIVE core-db-01 REJECT
/run ACUTE_0DAY_CVE_INTAKE POSITIVE api-gateway-01 APPROVE

分步命令:
/scenario ACUTE_0DAY_BLOCK
/mode POSITIVE
/target corp-app-gateway-01
/decision APPROVE

自然语言输入:
高危 0day 阻断 正向样本 目标 corp-app-gateway-01 批准  
待审批 0day 阻断 目标 dmz-web-02 自动  
系统漏洞可利用性研判 负向 资产 core-db-01 拒绝  
CVE 情报摄取 目标 api-gateway-01 通过

SCENARIO_ID：

- ACUTE_0DAY_BLOCK
- ACUTE_0DAY_PENDING_APPROVAL
- ACUTE_0DAY_CVE_INTAKE
- SYSTEM_VULN_CHECK
- MODE：POSITIVE / NEGATIVE
- DECISION：APPROVE / REJECT / AUTO（或 DEFAULT）
