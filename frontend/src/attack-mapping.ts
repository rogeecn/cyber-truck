import type { UnifiedInteractionResponse } from './types/unified-contract';

export type AttackTactic =
  | 'Reconnaissance'
  | 'Initial Access'
  | 'Execution'
  | 'Persistence'
  | 'Privilege Escalation'
  | 'Defense Evasion'
  | 'Credential Access'
  | 'Discovery'
  | 'Lateral Movement'
  | 'Collection'
  | 'Command and Control'
  | 'Impact';

export const tacticDescription: Record<AttackTactic, string> = {
  Reconnaissance: 'External telemetry indicates adversary probing and asset profiling activity.',
  'Initial Access': 'Observed signals suggest exploitation or entry vector activation.',
  Execution: 'Indicators align with payload execution or suspicious runtime behavior.',
  Persistence: 'Events imply attacker mechanisms to maintain foothold.',
  'Privilege Escalation': 'Signals indicate attempt to raise privileges or bypass authorization.',
  'Defense Evasion': 'Behavior hints at control bypass, obfuscation, or anti-detection.',
  'Credential Access': 'Activity pattern suggests credential harvesting attempts.',
  Discovery: 'Observed interactions indicate environment and service discovery.',
  'Lateral Movement': 'Cross-asset correlation implies potential east-west movement.',
  Collection: 'Artifacts suggest staged collection of target data.',
  'Command and Control': 'Network traces align with callback or remote orchestration.',
  Impact: 'Indicators imply disruptive or destructive intent on target assets.'
};

function mapSourceToTactic(source: string): AttackTactic | null {
  if (source.includes('SURVEY')) {
    return 'Reconnaissance';
  }

  if (source.includes('THREAT_INTEL')) {
    return 'Impact';
  }

  if (source.includes('NDR') || source.includes('DNS')) {
    return 'Command and Control';
  }

  if (source.includes('NGFW')) {
    return 'Initial Access';
  }

  if (source.includes('IAM')) {
    return 'Privilege Escalation';
  }

  if (source.includes('EDR')) {
    return 'Execution';
  }

  return null;
}

export function mapToAttackTactic(interaction: UnifiedInteractionResponse): AttackTactic {
  const source = interaction.metadata.source.toUpperCase();
  const mapped = mapSourceToTactic(source);
  if (mapped !== null) {
    return mapped;
  }

  if (interaction.risk.level === 'CRITICAL') {
    return 'Impact';
  }

  if (interaction.risk.level === 'HIGH') {
    return 'Defense Evasion';
  }

  return 'Discovery';
}
