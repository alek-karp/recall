export interface VectorStorePolicyInputs {
  collectionName: string;
  allowPublicAccess: boolean;
  principalArns: string[];
}

/** Builds a stable OpenSearch Serverless policy name for this collection. */
export function buildPolicyName(collectionName: string, suffix: string): string {
  return `${collectionName}-${suffix}`;
}

/** Builds the encryption policy document for the vector collection. */
export function buildEncryptionPolicyDocument(collectionName: string): string {
  return JSON.stringify({
    Rules: [
      {
        ResourceType: "collection",
        Resource: [`collection/${collectionName}`],
      },
    ],
    AWSOwnedKey: true,
  });
}

/** Builds the network policy document for the vector collection. */
export function buildNetworkPolicyDocument(collectionName: string, allowPublicAccess: boolean): string {
  return JSON.stringify([
    {
      Rules: [
        {
          ResourceType: "collection",
          Resource: [`collection/${collectionName}`],
        },
        {
          ResourceType: "dashboard",
          Resource: [`collection/${collectionName}`],
        },
      ],
      AllowFromPublic: allowPublicAccess,
    },
  ]);
}

/** Builds the data access policy document for collection and index resources. */
export function buildDataAccessPolicyDocument(collectionName: string, principalArns: string[]): string {
  return JSON.stringify([
    {
      Description: "Access policy for vector collection and indexes",
      Rules: [
        {
          ResourceType: "collection",
          Resource: [`collection/${collectionName}`],
          Permission: ["aoss:*"],
        },
        {
          ResourceType: "index",
          Resource: [`index/${collectionName}/*`],
          Permission: ["aoss:*"],
        },
      ],
      Principal: principalArns,
    },
  ]);
}
