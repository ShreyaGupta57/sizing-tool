// AWS i3 family on-demand list prices, USD/hr (Linux).
// Mirror of backend/regions.py — keep in sync.
// Barclays discount is NOT applied here.

export type RegionInfo = {
  code: string;
  label: string;
  i3_2xlarge_hourly_usd: number;
  i3_4xlarge_hourly_usd: number;
  i3_8xlarge_hourly_usd: number;
  i3_16xlarge_hourly_usd: number;
};

export const AWS_REGIONS: RegionInfo[] = [
  { code: "af-south-1", label: "Africa (Cape Town)", i3_2xlarge_hourly_usd: 0.82, i3_4xlarge_hourly_usd: 1.64, i3_8xlarge_hourly_usd: 3.28, i3_16xlarge_hourly_usd: 6.56 },
  { code: "ap-east-1", label: "Asia Pacific (Hong Kong)", i3_2xlarge_hourly_usd: 0.824, i3_4xlarge_hourly_usd: 1.648, i3_8xlarge_hourly_usd: 3.296, i3_16xlarge_hourly_usd: 6.592 },
  { code: "ap-east-2", label: "Asia Pacific (Hyderabad)", i3_2xlarge_hourly_usd: 0.708, i3_4xlarge_hourly_usd: 1.416, i3_8xlarge_hourly_usd: 2.832, i3_16xlarge_hourly_usd: 5.664 },
  { code: "ap-northeast-1", label: "Asia Pacific (Tokyo)", i3_2xlarge_hourly_usd: 0.732, i3_4xlarge_hourly_usd: 1.464, i3_8xlarge_hourly_usd: 2.928, i3_16xlarge_hourly_usd: 5.856 },
  { code: "ap-northeast-2", label: "Asia Pacific (Seoul)", i3_2xlarge_hourly_usd: 0.732, i3_4xlarge_hourly_usd: 1.464, i3_8xlarge_hourly_usd: 2.928, i3_16xlarge_hourly_usd: 5.856 },
  { code: "ap-northeast-3", label: "Asia Pacific (Osaka)", i3_2xlarge_hourly_usd: 0.732, i3_4xlarge_hourly_usd: 1.464, i3_8xlarge_hourly_usd: 2.928, i3_16xlarge_hourly_usd: 5.856 },
  { code: "ap-south-1", label: "Asia Pacific (Mumbai)", i3_2xlarge_hourly_usd: 0.708, i3_4xlarge_hourly_usd: 1.416, i3_8xlarge_hourly_usd: 2.832, i3_16xlarge_hourly_usd: 5.664 },
  { code: "ap-south-2", label: "Asia Pacific (Hyderabad)", i3_2xlarge_hourly_usd: 0.708, i3_4xlarge_hourly_usd: 1.416, i3_8xlarge_hourly_usd: 2.832, i3_16xlarge_hourly_usd: 5.664 },
  { code: "ap-southeast-1", label: "Asia Pacific (Singapore)", i3_2xlarge_hourly_usd: 0.748, i3_4xlarge_hourly_usd: 1.496, i3_8xlarge_hourly_usd: 2.992, i3_16xlarge_hourly_usd: 5.984 },
  { code: "ap-southeast-2", label: "Asia Pacific (Sydney)", i3_2xlarge_hourly_usd: 0.748, i3_4xlarge_hourly_usd: 1.496, i3_8xlarge_hourly_usd: 2.992, i3_16xlarge_hourly_usd: 5.984 },
  { code: "ap-southeast-3", label: "Asia Pacific (Jakarta)", i3_2xlarge_hourly_usd: 0.748, i3_4xlarge_hourly_usd: 1.496, i3_8xlarge_hourly_usd: 2.992, i3_16xlarge_hourly_usd: 5.984 },
  { code: "ap-southeast-4", label: "Asia Pacific (Melbourne)", i3_2xlarge_hourly_usd: 0.748, i3_4xlarge_hourly_usd: 1.496, i3_8xlarge_hourly_usd: 2.992, i3_16xlarge_hourly_usd: 5.984 },
  { code: "ca-central-1", label: "Canada (Central)", i3_2xlarge_hourly_usd: 0.688, i3_4xlarge_hourly_usd: 1.376, i3_8xlarge_hourly_usd: 2.752, i3_16xlarge_hourly_usd: 5.504 },
  { code: "eu-central-1", label: "EU (Frankfurt)", i3_2xlarge_hourly_usd: 0.744, i3_4xlarge_hourly_usd: 1.488, i3_8xlarge_hourly_usd: 2.976, i3_16xlarge_hourly_usd: 5.952 },
  { code: "eu-central-2", label: "EU (Zurich)", i3_2xlarge_hourly_usd: 0.818, i3_4xlarge_hourly_usd: 1.637, i3_8xlarge_hourly_usd: 3.274, i3_16xlarge_hourly_usd: 6.547 },
  { code: "eu-north-1", label: "EU (Stockholm)", i3_2xlarge_hourly_usd: 0.652, i3_4xlarge_hourly_usd: 1.304, i3_8xlarge_hourly_usd: 2.608, i3_16xlarge_hourly_usd: 5.216 },
  { code: "eu-south-1", label: "EU (Milan)", i3_2xlarge_hourly_usd: 0.724, i3_4xlarge_hourly_usd: 1.448, i3_8xlarge_hourly_usd: 2.896, i3_16xlarge_hourly_usd: 5.792 },
  { code: "eu-south-2", label: "EU (Spain)", i3_2xlarge_hourly_usd: 0.688, i3_4xlarge_hourly_usd: 1.376, i3_8xlarge_hourly_usd: 2.752, i3_16xlarge_hourly_usd: 5.504 },
  { code: "eu-west-1", label: "EU (Ireland)", i3_2xlarge_hourly_usd: 0.688, i3_4xlarge_hourly_usd: 1.376, i3_8xlarge_hourly_usd: 2.752, i3_16xlarge_hourly_usd: 5.504 },
  { code: "eu-west-2", label: "EU (London)", i3_2xlarge_hourly_usd: 0.724, i3_4xlarge_hourly_usd: 1.448, i3_8xlarge_hourly_usd: 2.896, i3_16xlarge_hourly_usd: 5.792 },
  { code: "eu-west-3", label: "EU (Paris)", i3_2xlarge_hourly_usd: 0.724, i3_4xlarge_hourly_usd: 1.448, i3_8xlarge_hourly_usd: 2.896, i3_16xlarge_hourly_usd: 5.792 },
  { code: "il-central-1", label: "Israel (Tel Aviv)", i3_2xlarge_hourly_usd: 0.722, i3_4xlarge_hourly_usd: 1.445, i3_8xlarge_hourly_usd: 2.89, i3_16xlarge_hourly_usd: 5.779 },
  { code: "me-central-1", label: "Middle East (UAE)", i3_2xlarge_hourly_usd: 0.757, i3_4xlarge_hourly_usd: 1.514, i3_8xlarge_hourly_usd: 3.027, i3_16xlarge_hourly_usd: 6.054 },
  { code: "me-south-1", label: "Middle East (Bahrain)", i3_2xlarge_hourly_usd: 0.757, i3_4xlarge_hourly_usd: 1.514, i3_8xlarge_hourly_usd: 3.027, i3_16xlarge_hourly_usd: 6.054 },
  { code: "sa-east-1", label: "South America (São Paulo)", i3_2xlarge_hourly_usd: 0.996, i3_4xlarge_hourly_usd: 1.992, i3_8xlarge_hourly_usd: 3.984, i3_16xlarge_hourly_usd: 7.968 },
  { code: "us-east-1", label: "US East (N. Virginia)", i3_2xlarge_hourly_usd: 0.624, i3_4xlarge_hourly_usd: 1.248, i3_8xlarge_hourly_usd: 2.496, i3_16xlarge_hourly_usd: 4.992 },
  { code: "us-east-2", label: "US East (Ohio)", i3_2xlarge_hourly_usd: 0.624, i3_4xlarge_hourly_usd: 1.248, i3_8xlarge_hourly_usd: 2.496, i3_16xlarge_hourly_usd: 4.992 },
  { code: "us-gov-east-1", label: "AWS GovCloud (US-East)", i3_2xlarge_hourly_usd: 0.752, i3_4xlarge_hourly_usd: 1.504, i3_8xlarge_hourly_usd: 3.008, i3_16xlarge_hourly_usd: 6.016 },
  { code: "us-west-1", label: "US West (N. California)", i3_2xlarge_hourly_usd: 0.688, i3_4xlarge_hourly_usd: 1.376, i3_8xlarge_hourly_usd: 2.752, i3_16xlarge_hourly_usd: 5.504 },
  { code: "us-west-2", label: "US West (Oregon)", i3_2xlarge_hourly_usd: 0.624, i3_4xlarge_hourly_usd: 1.248, i3_8xlarge_hourly_usd: 2.496, i3_16xlarge_hourly_usd: 4.992 },
];

export const DEFAULT_REGION = "eu-west-2";

const INSTANCE_KEYS = {
  "i3.2xlarge": "i3_2xlarge_hourly_usd",
  "i3.4xlarge": "i3_4xlarge_hourly_usd",
  "i3.8xlarge": "i3_8xlarge_hourly_usd",
  "i3.16xlarge": "i3_16xlarge_hourly_usd",
} as const;

export function hourlyPrice(
  code: string,
  instance: keyof typeof INSTANCE_KEYS = "i3.2xlarge",
): number {
  const r =
    AWS_REGIONS.find((x) => x.code === code) ??
    AWS_REGIONS.find((x) => x.code === DEFAULT_REGION);
  if (!r) return 0.724;
  const k = INSTANCE_KEYS[instance];
  return (r as unknown as Record<string, number>)[k] ?? r.i3_2xlarge_hourly_usd;
}

export function regionLabel(code: string): string {
  return AWS_REGIONS.find((r) => r.code === code)?.label ?? code;
}

/**
 * ETL AWS = list_price × (1 driver + workers) × runtime_hours × jobs/day × days/month
 * (ETL uses i3.2xlarge for both driver and workers.)
 */
export function awsMonthlyCost({
  regionCode,
  workers,
  runtimeHours,
  jobsPerDay,
  daysPerMonth,
}: {
  regionCode: string;
  workers: number;
  runtimeHours: number;
  jobsPerDay: number;
  daysPerMonth: number;
}): number {
  return (
    hourlyPrice(regionCode, "i3.2xlarge") *
    (1 + workers) *
    runtimeHours *
    jobsPerDay *
    daysPerMonth
  );
}
