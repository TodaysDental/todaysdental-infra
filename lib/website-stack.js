import { readFileSync } from 'node:fs';
import { CfnOutput, Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as route53 from 'aws-cdk-lib/aws-route53';
import * as s3 from 'aws-cdk-lib/aws-s3';

/** One website: bucket, CloudFront, certificate and the role GitHub deploys with. */
export class WebsiteStack extends Stack {
  constructor(scope, id, { site, ...props }) {
    super(scope, id, props);
    const names = [site.domain, `www.${site.domain}`];

    // CloudFront's access logs, kept for 90 days.
    const logs = new s3.Bucket(this, 'Logs', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      objectOwnership: s3.ObjectOwnership.BUCKET_OWNER_PREFERRED, // CloudFront's logs need it
      lifecycleRules: [{ expiration: Duration.days(90) }],
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // The website's files. Only CloudFront can read them.
    const bucket = new s3.Bucket(this, 'Site', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: true,
      lifecycleRules: [{
        noncurrentVersionExpiration: Duration.days(30),
        abortIncompleteMultipartUploadAfter: Duration.days(7),
      }],
      removalPolicy: RemovalPolicy.RETAIN,
    });

    // The pages that exist, filled in by each deploy. Partners and Services
    // answer an unknown address differently from a known one.
    const pages = site.pageList ? new cloudfront.KeyValueStore(this, 'Pages', {
      comment: `Pages of ${site.domain}`,
    }) : undefined;

    // Which file answers which address, and the redirects.
    const routing = new cloudfront.Function(this, 'Routing', {
      comment: `Addresses of ${site.domain}`,
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(
        readFileSync(new URL(`../functions/${site.routing}`, import.meta.url), 'utf8'),
      ),
      keyValueStore: pages,
    });

    // Made before the switch, so it is ready when the domain moves here. This
    // adds a validation record to the domain's DNS and changes no other record.
    const certificate = new acm.Certificate(this, 'Certificate', {
      domainName: names[0],
      subjectAlternativeNames: names.slice(1),
      validation: acm.CertificateValidation.fromDns(
        route53.HostedZone.fromHostedZoneAttributes(this, 'Zone', {
          hostedZoneId: site.hostedZoneId,
          zoneName: site.domain,
        }),
      ),
    });

    const distribution = new cloudfront.Distribution(this, 'Cdn', {
      comment: site.domain,
      ...(site.live && {
        domainNames: names,
        certificate,
        minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
      }),
      defaultRootObject: 'index.html',
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      priceClass: cloudfront.PriceClass.PRICE_CLASS_ALL, // every region, like Amplify
      logBucket: logs,
      logFilePrefix: 'cloudfront/',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        compress: true,
        functionAssociations: [{
          function: routing,
          eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
        }],
      },
      // S3 answers 403 for a missing file, because CloudFront may not list the bucket.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 404,
        responsePagePath: site.notFoundPage,
        ttl: Duration.seconds(10),
      })),
    });

    new cloudwatch.Alarm(this, 'ServerErrors', {
      alarmDescription: `${site.domain}: over 1% of answers are server errors`,
      metric: new cloudwatch.Metric({
        namespace: 'AWS/CloudFront',
        metricName: '5xxErrorRate',
        dimensionsMap: { DistributionId: distribution.distributionId, Region: 'Global' },
        period: Duration.minutes(5),
        statistic: 'Average',
      }),
      threshold: 1,
      evaluationPeriods: 2,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    // GitHub Actions signs in with this role, from the main branch of this
    // website's repo only. There are no AWS keys to store in GitHub.
    const github = 'token.actions.githubusercontent.com';
    const role = new iam.Role(this, 'DeployRole', {
      description: `GitHub deploys ${site.domain}`,
      maxSessionDuration: Duration.hours(1),
      assumedBy: new iam.WebIdentityPrincipal(`arn:aws:iam::${this.account}:oidc-provider/${github}`, {
        StringEquals: {
          [`${github}:aud`]: 'sts.amazonaws.com',
          [`${github}:sub`]: `repo:${site.repo}:ref:refs/heads/main`,
        },
      }),
    });
    role.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:ListBucket'],
      resources: [bucket.bucketArn],
    }));
    role.addToPolicy(new iam.PolicyStatement({
      actions: ['s3:PutObject', 's3:DeleteObject'],
      resources: [bucket.arnForObjects('*')],
    }));
    role.addToPolicy(new iam.PolicyStatement({
      actions: ['cloudfront:CreateInvalidation', 'cloudfront:GetInvalidation'],
      resources: [this.formatArn({
        service: 'cloudfront', region: '', resource: 'distribution', resourceName: distribution.distributionId,
      })],
    }));
    if (pages) {
      role.addToPolicy(new iam.PolicyStatement({
        actions: [
          'cloudfront-keyvaluestore:DescribeKeyValueStore',
          'cloudfront-keyvaluestore:ListKeys',
          'cloudfront-keyvaluestore:UpdateKeys',
        ],
        resources: [pages.keyValueStoreArn],
      }));
    }

    // The GitHub variables of the website's repo (README.md, "GitHub variables").
    new CfnOutput(this, 'AwsDeployRoleArn', { value: role.roleArn });
    new CfnOutput(this, 'SiteBucket', { value: bucket.bucketName });
    new CfnOutput(this, 'CloudFrontDistributionId', { value: distribution.distributionId });
    if (pages) new CfnOutput(this, 'CloudFrontPagesArn', { value: pages.keyValueStoreArn });
    new CfnOutput(this, 'TestAddress', { value: `https://${distribution.distributionDomainName}` });
  }
}
