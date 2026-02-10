import { Aws, CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import { CfnAccessPolicy, CfnCollection, CfnSecurityPolicy } from "aws-cdk-lib/aws-opensearchserverless";
import { Construct } from "constructs";

interface VectorStoreStackProps extends StackProps {
  collectionName: string;
  allowPublicAccess: boolean;
  allowedPrincipalArns: string[];
}

/** Creates an OpenSearch Serverless vector collection and required policies. */
export class VectorStoreStack extends Stack {
  public constructor(scope: Construct, id: string, props: VectorStoreStackProps) {
    super(scope, id, props);

    const principalArns =
      props.allowedPrincipalArns.length > 0
        ? props.allowedPrincipalArns
        : [`arn:aws:iam::${Aws.ACCOUNT_ID}:root`];

    const encryptionPolicy = new CfnSecurityPolicy(this, "VectorCollectionEncryptionPolicy", {
      name: `${props.collectionName}-encryption`,
      type: "encryption",
      policy: JSON.stringify({
        Rules: [
          {
            ResourceType: "collection",
            Resource: [`collection/${props.collectionName}`],
          },
        ],
        AWSOwnedKey: true,
      }),
    });

    const networkPolicy = new CfnSecurityPolicy(this, "VectorCollectionNetworkPolicy", {
      name: `${props.collectionName}-network`,
      type: "network",
      policy: JSON.stringify([
        {
          Rules: [
            {
              ResourceType: "collection",
              Resource: [`collection/${props.collectionName}`],
            },
            {
              ResourceType: "dashboard",
              Resource: [`collection/${props.collectionName}`],
            },
          ],
          AllowFromPublic: props.allowPublicAccess,
        },
      ]),
    });

    const collection = new CfnCollection(this, "VectorCollection", {
      name: props.collectionName,
      type: "VECTORSEARCH",
      description: "Vector collection for decision timeline retrieval workloads",
    });
    collection.addDependency(encryptionPolicy);
    collection.addDependency(networkPolicy);

    new CfnAccessPolicy(this, "VectorCollectionDataAccessPolicy", {
      name: `${props.collectionName}-data-access`,
      type: "data",
      policy: JSON.stringify([
        {
          Description: "Access policy for vector collection and indexes",
          Rules: [
            {
              ResourceType: "collection",
              Resource: [`collection/${props.collectionName}`],
              Permission: ["aoss:*"],
            },
            {
              ResourceType: "index",
              Resource: [`index/${props.collectionName}/*`],
              Permission: ["aoss:*"],
            },
          ],
          Principal: principalArns,
        },
      ]),
    });

    new CfnOutput(this, "VectorCollectionArn", {
      description: "OpenSearch Serverless collection ARN",
      value: collection.attrArn,
    });

    new CfnOutput(this, "VectorCollectionEndpoint", {
      description: "Endpoint used for indexing and search",
      value: collection.attrCollectionEndpoint,
    });

    new CfnOutput(this, "VectorCollectionDashboardEndpoint", {
      description: "OpenSearch Dashboards endpoint",
      value: collection.attrDashboardEndpoint,
    });
  }
}
