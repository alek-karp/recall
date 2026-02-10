import { Aws, CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import { CfnAccessPolicy, CfnCollection, CfnSecurityPolicy } from "aws-cdk-lib/aws-opensearchserverless";
import { Construct } from "constructs";
import {
  buildDataAccessPolicyDocument,
  buildEncryptionPolicyDocument,
  buildNetworkPolicyDocument,
  buildPolicyName,
} from "../opensearch/vector-store-policies.js";

export interface VectorStoreStackProps extends StackProps {
  collectionName: string;
  allowPublicAccess: boolean;
  allowedPrincipalArns: string[];
}

/** Returns policy principals with a default root fallback for the current account. */
function resolvePrincipalArns(allowedPrincipalArns: string[]): string[] {
  if (allowedPrincipalArns.length > 0) {
    return allowedPrincipalArns;
  }

  return [`arn:aws:iam::${Aws.ACCOUNT_ID}:root`];
}

/** Creates an OpenSearch Serverless vector collection and required policies. */
export class VectorStoreStack extends Stack {
  public constructor(scope: Construct, id: string, props: VectorStoreStackProps) {
    super(scope, id, props);

    const principalArns = resolvePrincipalArns(props.allowedPrincipalArns);

    const encryptionPolicy = new CfnSecurityPolicy(this, "VectorCollectionEncryptionPolicy", {
      name: buildPolicyName(props.collectionName, "encryption"),
      type: "encryption",
      policy: buildEncryptionPolicyDocument(props.collectionName),
    });

    const networkPolicy = new CfnSecurityPolicy(this, "VectorCollectionNetworkPolicy", {
      name: buildPolicyName(props.collectionName, "network"),
      type: "network",
      policy: buildNetworkPolicyDocument(props.collectionName, props.allowPublicAccess),
    });

    const collection = new CfnCollection(this, "VectorCollection", {
      name: props.collectionName,
      type: "VECTORSEARCH",
      description: "Vector collection for decision timeline retrieval workloads",
    });
    collection.addDependency(encryptionPolicy);
    collection.addDependency(networkPolicy);

    new CfnAccessPolicy(this, "VectorCollectionDataAccessPolicy", {
      name: buildPolicyName(props.collectionName, "data-access"),
      type: "data",
      policy: buildDataAccessPolicyDocument(props.collectionName, principalArns),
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
