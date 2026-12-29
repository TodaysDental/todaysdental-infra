#!/usr/bin/env bash
# Points a website's domain and www at its new CloudFront distribution.
# Changes only those two names; mail, app, api and the rest are not touched.
#
#   scripts/dns.sh flowance            shows the change, changes nothing
#   scripts/dns.sh flowance --apply    saves today's records, then makes it
set -euo pipefail
cd "$(dirname "$0")/.."

site=${1:?usage: scripts/dns.sh <flowance|partners|services> [--apply]}
read -r domain zone stack live < <(node --input-type=module -e "
  import { SITES } from './lib/sites.js';
  const s = SITES.find((s) => s.id === process.argv[1]);
  if (!s) { console.error('Unknown site'); process.exit(1); }
  console.log(s.domain, s.hostedZoneId, s.stackName, s.live);" "$site")
[ "$live" = true ] || { echo "Set live: true for $site in lib/sites.js and deploy it first."; exit 1; }

export AWS_PAGER=""
id=$(aws cloudformation describe-stacks --region us-east-1 --stack-name "$stack" \
  --query "Stacks[0].Outputs[?OutputKey=='CloudFrontDistributionId'].OutputValue" --output text)
target=$(aws cloudfront get-distribution --id "$id" --query Distribution.DomainName --output text)
aliases=$(aws cloudfront get-distribution --id "$id" \
  --query 'Distribution.DistributionConfig.Aliases.Items' --output text)
for name in "$domain" "www.$domain"; do
  grep -qw -- "$name" <<< "$aliases" || { echo "$id does not answer for $name yet. Deploy the stack first."; exit 1; }
done

current=$(aws route53 list-resource-record-sets --hosted-zone-id "$zone" --output json \
  | jq --arg a "$domain." --arg w "www.$domain." \
    '[.ResourceRecordSets[] | select((.Name == $a or .Name == $w) and (.Type == "A" or .Type == "AAAA" or .Type == "CNAME"))]')
# Z2FDTNDATAQYW2 is CloudFront's own zone, the same for everyone.
change=$(jq --arg a "$domain." --arg w "www.$domain." --arg t "$target." '
  { Comment: "Website moved to S3 and CloudFront",
    Changes: (
      [.[] | { Action: "DELETE", ResourceRecordSet: . }] +
      [$a, $w | { Action: "CREATE", ResourceRecordSet: { Name: ., Type: "A",
        AliasTarget: { HostedZoneId: "Z2FDTNDATAQYW2", DNSName: $t, EvaluateTargetHealth: false } } }]) }' <<< "$current")

echo "$change" | jq -r '.Changes[] | "\(.Action)\t\(.ResourceRecordSet.Name)\t\(.ResourceRecordSet.Type)\t\(.ResourceRecordSet.AliasTarget.DNSName // .ResourceRecordSet.ResourceRecords[0].Value)"'
[ "${2:-}" = --apply ] || { echo "Nothing changed. Add --apply to make this change."; exit 0; }

backup="dns-backup-$site-$(date +%Y%m%d-%H%M%S).json"
echo "$current" > "$backup"
echo "Today's records are saved in $backup"
# One batch: Route 53 makes all of it or none of it.
change_id=$(aws route53 change-resource-record-sets --hosted-zone-id "$zone" \
  --change-batch "$change" --query ChangeInfo.Id --output text)
aws route53 wait resource-record-sets-changed --id "$change_id"
echo "Done: $domain and www.$domain point to $target"
