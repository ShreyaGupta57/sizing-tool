import { create } from "zustand";
import { v4 as uuid } from "uuid";
import { DEFAULT_REGION } from "@/lib/regions";

// --- ETL types (mirror of backend EtlSizingIn / EtlSizingOut) ---

export type Complexity = "simple" | "medium" | "complex";

export type EtlInputs = {
  complexity: Complexity;
  input_gb: number;
  jobs_per_day: number;
  production_days_per_month: number;
  runtime_sla_minutes: number | null;
  months: number;
  annual_data_growth_pct: number;
};

export type EtlResult = {
  chosen_workers: number;
  target_minutes: number;
  target_minutes_source: "user_sla" | "default_by_complexity";
  input_mb: number;
  partitions: number;
  spark_slots: number;
  iterations: number;
  complexity_seconds: number;
  runtime_minutes: number;
  runtime_hours: number;
  cluster_dbu_per_hour: number;
  dbus_per_run: number;
  dbus_per_month: number;
  dbu_monthly: number;
  aws_hourly_per_node: number;
  aws_monthly: number;
  monthly_cost: number;
  annual_data_growth_pct: number;
  monthly_growth_factor: number;
  final_month_cost: number;
  months: number;
  total_cost: number;
};

export const ETL_DEFAULT_INPUTS: EtlInputs = {
  complexity: "complex",
  input_gb: 32,
  jobs_per_day: 1,
  production_days_per_month: 30,
  runtime_sla_minutes: 12,
  months: 24,
  annual_data_growth_pct: 0,
};

// --- Development (ETL only) ---

export type EtlDevInputs = {
  developers: number;
  hours_per_day: number;
  days_per_month: number;
  months: number;
};

export type EtlDevResult = {
  developers: number;
  num_clusters: number;
  workers_per_cluster: number;
  cluster_dbu_per_hour: number;
  total_dbu_per_hour: number;
  dbus_per_month: number;
  monthly_dbu_cost: number;
  aws_hourly_per_node: number;
  aws_monthly: number;
  monthly_cost: number;
  months: number;
  total_dbu_cost: number;
  total_cost: number;
};

export const ETL_DEV_DEFAULT_INPUTS: EtlDevInputs = {
  developers: 3,
  hours_per_day: 6,
  days_per_month: 20,
  months: 6,
};

// --- SQL Analytics (production only) ---

export type WarehouseSize = "small" | "medium" | "large" | "4x-large";

export type SqlInputs = {
  users: number;
  data_per_query_gb: number;
  uptime_hours_per_day: number;
  days_per_month: number;
  months: number;
  annual_data_growth_pct: number;
};

export type SqlResult = {
  warehouse_size: WarehouseSize;
  warehouse_size_label: string;
  workers_per_cluster: number;
  driver_instance: string;
  concurrent_users: number;
  num_clusters: number;
  hours_per_day: number;
  cost_per_hour_per_cluster: number;
  list_dbu_price: number;
  barclays_discount: number;
  dbu_per_hour_per_cluster: number;
  aws_driver_hourly_usd: number;
  aws_workers_hourly_usd: number;
  dbu_monthly: number;
  aws_monthly: number;
  monthly_cost: number;
  annual_data_growth_pct: number;
  monthly_growth_factor: number;
  monthly_costs: number[];
  monthly_sizes: WarehouseSize[];
  months: number;
  total_cost: number;
};

export const SQL_DEFAULT_INPUTS: SqlInputs = {
  users: 60,
  data_per_query_gb: 5,
  uptime_hours_per_day: 10,
  days_per_month: 20,
  months: 24,
  annual_data_growth_pct: 0,
};

// --- SQL Development ---

export type SqlDevInputs = {
  developers: number;
  data_per_query_gb: number;
  hours_per_day: number;
  days_per_month: number;
  months: number;
};

export type SqlDevResult = {
  warehouse_size: WarehouseSize;
  warehouse_size_label: string;
  workers_per_cluster: number;
  driver_instance: string;
  developers: number;
  num_clusters: number;
  dbu_per_hour_per_cluster: number;
  cost_per_hour_per_cluster: number;
  list_dbu_price: number;
  barclays_discount: number;
  aws_driver_hourly_usd: number;
  aws_workers_hourly_usd: number;
  dbu_monthly: number;
  aws_monthly: number;
  monthly_cost: number;
  months: number;
  total_cost: number;
};

export const SQL_DEV_DEFAULT_INPUTS: SqlDevInputs = {
  developers: 3,
  data_per_query_gb: 5,
  hours_per_day: 6,
  days_per_month: 20,
  months: 6,
};

// --- BI Daily (once-daily refresh dashboards) ---

export type BiDailyInputs = {
  daily_reports: number;
  refresh_minutes_per_report: number;
  data_per_refresh_gb: number;
  days_per_month: number;
  months: number;
  annual_data_growth_pct: number;
};

export type BiDailyResult = {
  warehouse_size: WarehouseSize;
  warehouse_size_label: string;
  workers_per_cluster: number;
  driver_instance: string;
  daily_reports: number;
  num_clusters: number;
  total_refresh_hours_per_day: number;
  refresh_minutes_per_report: number;
  cost_per_hour_per_cluster: number;
  list_dbu_price: number;
  barclays_discount: number;
  dbu_per_hour_per_cluster: number;
  aws_driver_hourly_usd: number;
  aws_workers_hourly_usd: number;
  dbu_monthly: number;
  aws_monthly: number;
  monthly_cost: number;
  annual_data_growth_pct: number;
  monthly_growth_factor: number;
  final_month_cost: number;
  months: number;
  total_cost: number;
};

export const BI_DAILY_DEFAULT_INPUTS: BiDailyInputs = {
  daily_reports: 20,
  refresh_minutes_per_report: 5,
  data_per_refresh_gb: 5,
  days_per_month: 30,
  months: 24,
  annual_data_growth_pct: 0,
};

// --- AI / ML ---

export type MlModelType =
  | "classical"
  | "deep_learning"
  | "llm_finetune"
  | "embeddings";
export type RetrainCadence =
  | "continuous"
  | "daily"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "once";
export type GpuTrainingTier = "small" | "medium" | "large";
export type CpuTrainingTier = "small" | "medium" | "large";
export type TrainingCompute = "cpu" | "gpu";
export type ServingCompute = "cpu" | "gpu";
export type ServingTier = "small" | "medium" | "large" | "xl" | "2xl";

export type AimlTrainingInputs = {
  model_type: MlModelType;
  num_models: number;
  retrain_cadence: RetrainCadence;
  training_data_gb_per_model: number;
  training_compute: TrainingCompute;
  gpu_tier: GpuTrainingTier | null; // null = auto-pick (used when training_compute=gpu)
  cpu_tier: CpuTrainingTier | null; // null = auto-pick (used when training_compute=cpu)
  hours_per_run: number | null;     // null = auto-estimate
  training_period_months: number;
};

export type AimlTrainingResult = {
  model_type: MlModelType;
  num_models: number;
  retrain_cadence: RetrainCadence;
  runs_per_month: number;
  training_data_gb_per_model: number;
  training_compute: TrainingCompute;
  tier: "small" | "medium" | "large";
  tier_label: string;
  compute_model: string;     // GPU model ("A10G") or CPU instance type ("i3.2xlarge")
  instance_family: string;
  units_per_run: number;     // GPUs per instance (GPU) or worker nodes per run (CPU)
  hours_per_run: number;
  hours_per_run_source: "user" | "auto";
  dbu_per_hour_per_unit: number;
  list_dbu_price: number;
  cost_per_hour_per_unit: number;
  aws_hourly_per_unit: number;
  dbu_monthly: number;
  aws_monthly: number;
  monthly_cost: number;
  months: number;
  total_cost: number;
};

export const AIML_TRAINING_DEFAULT_INPUTS: AimlTrainingInputs = {
  model_type: "deep_learning",
  num_models: 1,
  retrain_cadence: "monthly",
  training_data_gb_per_model: 50,
  training_compute: "gpu",
  gpu_tier: null,
  cpu_tier: null,
  hours_per_run: null,
  training_period_months: 6,
};

export type ServingMode = "realtime" | "batch";

export type AimlServingInputs = {
  mode: ServingMode;
  compute: ServingCompute;
  // Real-time only
  queries_per_second: number;
  model_execution_latency_sec: number;
  uptime_hours_per_day: number;
  scale_to_zero: boolean;
  // Batch only
  records_per_run: number;
  latency_per_record_sec: number;
  runs_per_month: number;
  // Both
  days_per_month: number;
  months: number;
  model_size_gb: number | null;
};

export type AimlServingResult = {
  mode: ServingMode;
  compute: ServingCompute;
  tier: ServingTier;
  tier_label: string;
  avg_concurrency: number;
  min_concurrency: number;
  max_concurrency: number;
  batch_runtime_hours_per_run: number;
  batch_runtime_hours_per_month: number;
  batch_runs_per_month: number;
  dbu_per_hour: number;
  list_dbu_price: number;
  cost_per_hour: number;
  billable_hours_per_day: number;
  dbu_monthly: number;
  monthly_cost: number;
  months: number;
  total_cost: number;
};

export const AIML_SERVING_DEFAULT_INPUTS: AimlServingInputs = {
  mode: "realtime",
  compute: "cpu",
  queries_per_second: 10,
  model_execution_latency_sec: 0.1,
  uptime_hours_per_day: 24,
  scale_to_zero: false,
  records_per_run: 1_000_000,
  latency_per_record_sec: 0.01,
  runs_per_month: 30,
  days_per_month: 30,
  months: 24,
  model_size_gb: null,
};

// --- Use case shape ---

export type WorkloadKind = "etl" | "sql" | "bi" | "aiml";

export const WORKLOAD_KINDS: WorkloadKind[] = ["etl", "sql", "bi", "aiml"];

export const WORKLOAD_LABELS: Record<WorkloadKind, string> = {
  etl: "ETL",
  sql: "SQL Analytics",
  bi: "BI",
  aiml: "AI / ML",
};

export type WorkloadState = {
  enabled: boolean;
  // ETL: prod + dev
  etlInputs?: EtlInputs;
  etlResult?: EtlResult;
  etlDevEnabled?: boolean;
  etlDevInputs?: EtlDevInputs;
  etlDevResult?: EtlDevResult;
  // SQL Analytics: prod + dev
  sqlInputs?: SqlInputs;
  sqlResult?: SqlResult;
  sqlDevEnabled?: boolean;
  sqlDevInputs?: SqlDevInputs;
  sqlDevResult?: SqlDevResult;
  // BI: dev (reuses SQL dev shape) + live (reuses SQL prod shape) + daily refresh
  biDevEnabled?: boolean;
  biDevInputs?: SqlDevInputs;
  biDevResult?: SqlDevResult;
  biLiveEnabled?: boolean;
  biLiveInputs?: SqlInputs;
  biLiveResult?: SqlResult;
  biDailyEnabled?: boolean;
  biDailyInputs?: BiDailyInputs;
  biDailyResult?: BiDailyResult;
  // AI/ML: training (dev-like) + serving (prod-like)
  aimlTrainingEnabled?: boolean;
  aimlTrainingInputs?: AimlTrainingInputs;
  aimlTrainingResult?: AimlTrainingResult;
  aimlServingEnabled?: boolean;
  aimlServingInputs?: AimlServingInputs;
  aimlServingResult?: AimlServingResult;
};

export type UseCase = {
  id: string;
  name: string;
  region: string;
  workloads: Record<WorkloadKind, WorkloadState>;
};

const emptyWorkloads = (): Record<WorkloadKind, WorkloadState> => ({
  etl: {
    enabled: false,
    etlInputs: { ...ETL_DEFAULT_INPUTS },
    etlDevEnabled: false,
    etlDevInputs: { ...ETL_DEV_DEFAULT_INPUTS },
  },
  sql: {
    enabled: false,
    sqlInputs: { ...SQL_DEFAULT_INPUTS },
    sqlDevEnabled: false,
    sqlDevInputs: { ...SQL_DEV_DEFAULT_INPUTS },
  },
  bi: {
    enabled: false,
    biDevEnabled: false,
    biDevInputs: { ...SQL_DEV_DEFAULT_INPUTS },
    biLiveEnabled: false,
    biLiveInputs: { ...SQL_DEFAULT_INPUTS },
    biDailyEnabled: false,
    biDailyInputs: { ...BI_DAILY_DEFAULT_INPUTS },
  },
  aiml: {
    enabled: false,
    aimlTrainingEnabled: false,
    aimlTrainingInputs: { ...AIML_TRAINING_DEFAULT_INPUTS },
    aimlServingEnabled: false,
    aimlServingInputs: { ...AIML_SERVING_DEFAULT_INPUTS },
  },
});

/**
 * Ensure a (possibly partial) persisted `workloads` map has an entry for every
 * WorkloadKind. Use-cases saved before a workload kind existed (e.g. `aiml`)
 * come back from Lakebase without that key; the UI reads `workloads.<kind>.enabled`
 * directly, so a missing kind would throw "Cannot read properties of undefined".
 * Backfills missing kinds with their disabled defaults; keeps existing kinds as-is.
 */
export function normalizeWorkloads(
  workloads: Partial<Record<WorkloadKind, WorkloadState>> | undefined,
): Record<WorkloadKind, WorkloadState> {
  return { ...emptyWorkloads(), ...(workloads ?? {}) };
}

// --- Store ---

type State = {
  useCases: UseCase[];
  region: string;
  hasSeededExample: boolean;
  /** True once `useLakebaseSync` has pulled the user's saved state from
   *  Lakebase. Components that auto-seed should wait for this so they don't
   *  race the hydration. */
  hydrated: boolean;
};

type Actions = {
  addUseCase: (name: string) => string;
  seedExample: () => string;
  renameUseCase: (id: string, name: string) => void;
  setUseCaseRegion: (id: string, region: string) => void;
  deleteUseCase: (id: string) => void;
  toggleWorkload: (id: string, kind: WorkloadKind, enabled: boolean) => void;
  setEtlInputs: (id: string, inputs: EtlInputs) => void;
  setEtlResult: (id: string, result: EtlResult | undefined) => void;
  toggleEtlDev: (id: string, enabled: boolean) => void;
  setEtlDevInputs: (id: string, inputs: EtlDevInputs) => void;
  setEtlDevResult: (id: string, result: EtlDevResult | undefined) => void;
  setSqlInputs: (id: string, inputs: SqlInputs) => void;
  setSqlResult: (id: string, result: SqlResult | undefined) => void;
  toggleSqlDev: (id: string, enabled: boolean) => void;
  setSqlDevInputs: (id: string, inputs: SqlDevInputs) => void;
  setSqlDevResult: (id: string, result: SqlDevResult | undefined) => void;
  toggleBiDev: (id: string, enabled: boolean) => void;
  setBiDevInputs: (id: string, inputs: SqlDevInputs) => void;
  setBiDevResult: (id: string, result: SqlDevResult | undefined) => void;
  toggleBiLive: (id: string, enabled: boolean) => void;
  setBiLiveInputs: (id: string, inputs: SqlInputs) => void;
  setBiLiveResult: (id: string, result: SqlResult | undefined) => void;
  toggleBiDaily: (id: string, enabled: boolean) => void;
  setBiDailyInputs: (id: string, inputs: BiDailyInputs) => void;
  setBiDailyResult: (id: string, result: BiDailyResult | undefined) => void;
  toggleAimlTraining: (id: string, enabled: boolean) => void;
  setAimlTrainingInputs: (id: string, inputs: AimlTrainingInputs) => void;
  setAimlTrainingResult: (id: string, result: AimlTrainingResult | undefined) => void;
  toggleAimlServing: (id: string, enabled: boolean) => void;
  setAimlServingInputs: (id: string, inputs: AimlServingInputs) => void;
  setAimlServingResult: (id: string, result: AimlServingResult | undefined) => void;
  setRegion: (code: string) => void;
  clearAll: () => void;
};

export const useUseCasesStore = create<State & Actions>()(
    (set) => ({
      useCases: [],
      region: DEFAULT_REGION,
      hasSeededExample: false,
      hydrated: false,

      setRegion: (code) => set({ region: code }),

      addUseCase: (name) => {
        const id = uuid();
        set((s) => ({
          useCases: [
            ...s.useCases,
            {
              id,
              name: name.trim() || "Untitled use case",
              region: s.region,
              workloads: emptyWorkloads(),
            },
          ],
        }));
        return id;
      },

      setUseCaseRegion: (id, region) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id === id ? { ...u, region } : u,
          ),
        })),

      seedExample: () => {
        const id = uuid();
        const example: UseCase = {
          id,
          name: "Customer 360 & Marketing Insights",
          region: "eu-west-2",
          workloads: {
            etl: {
              enabled: true,
              etlInputs: {
                complexity: "medium",
                input_gb: 50,
                jobs_per_day: 4,
                production_days_per_month: 30,
                runtime_sla_minutes: 20,
                months: 9,
                annual_data_growth_pct: 0,
              },
              etlDevEnabled: true,
              etlDevInputs: {
                developers: 3,
                hours_per_day: 6,
                days_per_month: 20,
                months: 6,
              },
            },
            sql: {
              enabled: true,
              sqlInputs: {
                users: 60,
                data_per_query_gb: 5,
                uptime_hours_per_day: 10,
                days_per_month: 20,
                months: 12,
                annual_data_growth_pct: 0,
              },
              sqlDevEnabled: false,
              sqlDevInputs: { ...SQL_DEV_DEFAULT_INPUTS },
            },
            bi: {
              enabled: true,
              biDevEnabled: false,
              biDevInputs: { ...SQL_DEV_DEFAULT_INPUTS },
              biLiveEnabled: true,
              biLiveInputs: {
                users: 30,
                data_per_query_gb: 5,
                uptime_hours_per_day: 12,
                days_per_month: 22,
                months: 12,
                annual_data_growth_pct: 0,
              },
              biDailyEnabled: true,
              biDailyInputs: {
                daily_reports: 20,
                refresh_minutes_per_report: 5,
                data_per_refresh_gb: 5,
                days_per_month: 30,
                months: 12,
                annual_data_growth_pct: 0,
              },
            },
            aiml: {
              enabled: false,
              aimlTrainingEnabled: false,
              aimlTrainingInputs: { ...AIML_TRAINING_DEFAULT_INPUTS },
              aimlServingEnabled: false,
              aimlServingInputs: { ...AIML_SERVING_DEFAULT_INPUTS },
            },
          },
        };
        set((s) => ({
          useCases: [...s.useCases, example],
          hasSeededExample: true,
        }));
        return id;
      },

      renameUseCase: (id, name) =>
        set((s) => ({
          useCases: s.useCases.map((u) => (u.id === id ? { ...u, name } : u)),
        })),

      deleteUseCase: (id) =>
        set((s) => ({ useCases: s.useCases.filter((u) => u.id !== id) })),

      toggleWorkload: (id, kind, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    [kind]: { ...u.workloads[kind], enabled },
                  },
                },
          ),
        })),

      setEtlInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    etl: { ...u.workloads.etl, etlInputs: inputs },
                  },
                },
          ),
        })),

      setEtlResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    etl: { ...u.workloads.etl, etlResult: result },
                  },
                },
          ),
        })),

      toggleEtlDev: (id, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    etl: {
                      ...u.workloads.etl,
                      etlDevEnabled: enabled,
                      // Backfill defaults for use cases created before dev existed
                      etlDevInputs:
                        u.workloads.etl.etlDevInputs ?? {
                          ...ETL_DEV_DEFAULT_INPUTS,
                        },
                    },
                  },
                },
          ),
        })),

      setEtlDevInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    etl: { ...u.workloads.etl, etlDevInputs: inputs },
                  },
                },
          ),
        })),

      setEtlDevResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    etl: { ...u.workloads.etl, etlDevResult: result },
                  },
                },
          ),
        })),

      setSqlInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    sql: { ...u.workloads.sql, sqlInputs: inputs },
                  },
                },
          ),
        })),

      setSqlResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    sql: { ...u.workloads.sql, sqlResult: result },
                  },
                },
          ),
        })),

      toggleSqlDev: (id, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    sql: {
                      ...u.workloads.sql,
                      sqlDevEnabled: enabled,
                      sqlDevInputs:
                        u.workloads.sql.sqlDevInputs ?? { ...SQL_DEV_DEFAULT_INPUTS },
                    },
                  },
                },
          ),
        })),

      setSqlDevInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    sql: { ...u.workloads.sql, sqlDevInputs: inputs },
                  },
                },
          ),
        })),

      setSqlDevResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    sql: { ...u.workloads.sql, sqlDevResult: result },
                  },
                },
          ),
        })),

      toggleBiDev: (id, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: {
                      ...u.workloads.bi,
                      biDevEnabled: enabled,
                      biDevInputs:
                        u.workloads.bi.biDevInputs ?? { ...SQL_DEV_DEFAULT_INPUTS },
                    },
                  },
                },
          ),
        })),

      setBiDevInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: { ...u.workloads.bi, biDevInputs: inputs },
                  },
                },
          ),
        })),

      setBiDevResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: { ...u.workloads.bi, biDevResult: result },
                  },
                },
          ),
        })),

      toggleBiLive: (id, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: {
                      ...u.workloads.bi,
                      biLiveEnabled: enabled,
                      biLiveInputs:
                        u.workloads.bi.biLiveInputs ?? { ...SQL_DEFAULT_INPUTS },
                    },
                  },
                },
          ),
        })),

      setBiLiveInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: { ...u.workloads.bi, biLiveInputs: inputs },
                  },
                },
          ),
        })),

      setBiLiveResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: { ...u.workloads.bi, biLiveResult: result },
                  },
                },
          ),
        })),

      toggleBiDaily: (id, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: {
                      ...u.workloads.bi,
                      biDailyEnabled: enabled,
                      biDailyInputs:
                        u.workloads.bi.biDailyInputs ?? { ...BI_DAILY_DEFAULT_INPUTS },
                    },
                  },
                },
          ),
        })),

      setBiDailyInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: { ...u.workloads.bi, biDailyInputs: inputs },
                  },
                },
          ),
        })),

      setBiDailyResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    bi: { ...u.workloads.bi, biDailyResult: result },
                  },
                },
          ),
        })),

      toggleAimlTraining: (id, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    aiml: {
                      ...u.workloads.aiml,
                      aimlTrainingEnabled: enabled,
                      aimlTrainingInputs:
                        u.workloads.aiml.aimlTrainingInputs ?? { ...AIML_TRAINING_DEFAULT_INPUTS },
                    },
                  },
                },
          ),
        })),

      setAimlTrainingInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    aiml: { ...u.workloads.aiml, aimlTrainingInputs: inputs },
                  },
                },
          ),
        })),

      setAimlTrainingResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    aiml: { ...u.workloads.aiml, aimlTrainingResult: result },
                  },
                },
          ),
        })),

      toggleAimlServing: (id, enabled) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    aiml: {
                      ...u.workloads.aiml,
                      aimlServingEnabled: enabled,
                      aimlServingInputs:
                        u.workloads.aiml.aimlServingInputs ?? { ...AIML_SERVING_DEFAULT_INPUTS },
                    },
                  },
                },
          ),
        })),

      setAimlServingInputs: (id, inputs) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    aiml: { ...u.workloads.aiml, aimlServingInputs: inputs },
                  },
                },
          ),
        })),

      setAimlServingResult: (id, result) =>
        set((s) => ({
          useCases: s.useCases.map((u) =>
            u.id !== id
              ? u
              : {
                  ...u,
                  workloads: {
                    ...u.workloads,
                    aiml: { ...u.workloads.aiml, aimlServingResult: result },
                  },
                },
          ),
        })),

      clearAll: () => set({ useCases: [] }),
    }),
);

// --- Derived helpers ---

export type CostBreakdown = {
  dbu: number; // monthly
  aws: number; // monthly
  monthly: number; // dbu + aws
  months: number;
  total: number; // monthly × months
};

export type UseCaseCostBreakdown = {
  prod: CostBreakdown;
  dev: CostBreakdown;
  monthly: number; // prod.monthly + dev.monthly
  total: number; // prod.total + dev.total
};

function emptyBreakdown(): CostBreakdown {
  return { dbu: 0, aws: 0, monthly: 0, months: 0, total: 0 };
}

export function useCaseCost(
  uc: UseCase,
  // Region is no longer read here: per-workload results already carry their
  // backend-computed AWS cost (aws_monthly). Kept for call-site compatibility.
  _fallbackRegion?: string,
): UseCaseCostBreakdown {
  const prod = emptyBreakdown();
  const dev = emptyBreakdown();

  // ETL production: DBU + AWS, runs for etlInputs.months
  let etlMonthly = 0;
  let etlMonths = 0;
  if (
    uc.workloads.etl.enabled &&
    uc.workloads.etl.etlResult &&
    uc.workloads.etl.etlInputs
  ) {
    const r = uc.workloads.etl.etlResult;
    const i = uc.workloads.etl.etlInputs;
    etlMonthly = r.monthly_cost ?? 0;
    etlMonths = i.months ?? 24;
    // Older results pre-date the dbu_monthly/aws_monthly split. Fall back to
    // 0 so the rollup doesn't poison with NaN; users can recalculate to refresh.
    prod.dbu += r.dbu_monthly ?? 0;
    prod.aws += r.aws_monthly ?? 0;
  }

  // SQL Analytics production: DBU side has Barclays discount baked in;
  // AWS side is region list price like ETL.
  let sqlMonthly = 0;
  let sqlMonths = 0;
  if (uc.workloads.sql.enabled && uc.workloads.sql.sqlResult) {
    const sqlR = uc.workloads.sql.sqlResult;
    sqlMonthly = sqlR.monthly_cost ?? 0;
    sqlMonths = sqlR.months ?? 0;
    prod.dbu += sqlR.dbu_monthly ?? 0;
    prod.aws += sqlR.aws_monthly ?? 0;
  }

  // BI Live (same shape as SQL prod)
  let biLiveMonthly = 0;
  let biLiveMonths = 0;
  if (
    uc.workloads.bi.enabled &&
    uc.workloads.bi.biLiveEnabled &&
    uc.workloads.bi.biLiveResult
  ) {
    const r = uc.workloads.bi.biLiveResult;
    biLiveMonthly = r.monthly_cost ?? 0;
    biLiveMonths = r.months ?? 0;
    prod.dbu += r.dbu_monthly ?? 0;
    prod.aws += r.aws_monthly ?? 0;
  }

  // BI Daily (refresh batch)
  let biDailyMonthly = 0;
  let biDailyMonths = 0;
  if (
    uc.workloads.bi.enabled &&
    uc.workloads.bi.biDailyEnabled &&
    uc.workloads.bi.biDailyResult
  ) {
    const r = uc.workloads.bi.biDailyResult;
    biDailyMonthly = r.monthly_cost ?? 0;
    biDailyMonths = r.months ?? 0;
    prod.dbu += r.dbu_monthly ?? 0;
    prod.aws += r.aws_monthly ?? 0;
  }

  prod.monthly = etlMonthly + sqlMonthly + biLiveMonthly + biDailyMonthly;
  prod.months = Math.max(etlMonths, sqlMonths, biLiveMonths, biDailyMonths);
  prod.total =
    etlMonthly * etlMonths +
    sqlMonthly * sqlMonths +
    biLiveMonthly * biLiveMonths +
    biDailyMonthly * biDailyMonths;

  // ETL Development
  let etlDevMonthly = 0;
  let etlDevMonths = 0;
  if (
    uc.workloads.etl.enabled &&
    uc.workloads.etl.etlDevEnabled &&
    uc.workloads.etl.etlDevResult &&
    uc.workloads.etl.etlDevInputs
  ) {
    const r = uc.workloads.etl.etlDevResult;
    const i = uc.workloads.etl.etlDevInputs;
    // Pre-schema-change results don't have monthly_cost/aws_monthly. Fall
    // back to monthly_dbu_cost for the total and 0 for AWS so we don't NaN.
    etlDevMonthly = r.monthly_cost ?? r.monthly_dbu_cost ?? 0;
    etlDevMonths = i.months ?? 6;
    dev.dbu += r.monthly_dbu_cost ?? 0;
    dev.aws += r.aws_monthly ?? 0;
  }

  // SQL Development
  let sqlDevMonthly = 0;
  let sqlDevMonths = 0;
  if (
    uc.workloads.sql.enabled &&
    uc.workloads.sql.sqlDevEnabled &&
    uc.workloads.sql.sqlDevResult
  ) {
    const r = uc.workloads.sql.sqlDevResult;
    sqlDevMonthly = r.monthly_cost ?? 0;
    sqlDevMonths = r.months ?? 0;
    dev.dbu += r.dbu_monthly ?? 0;
    dev.aws += r.aws_monthly ?? 0;
  }

  // BI Development (reuses SQL dev shape)
  let biDevMonthly = 0;
  let biDevMonths = 0;
  if (
    uc.workloads.bi.enabled &&
    uc.workloads.bi.biDevEnabled &&
    uc.workloads.bi.biDevResult
  ) {
    const r = uc.workloads.bi.biDevResult;
    biDevMonthly = r.monthly_cost ?? 0;
    biDevMonths = r.months ?? 0;
    dev.dbu += r.dbu_monthly ?? 0;
    dev.aws += r.aws_monthly ?? 0;
  }

  dev.monthly = etlDevMonthly + sqlDevMonthly + biDevMonthly;
  dev.months = Math.max(etlDevMonths, sqlDevMonths, biDevMonths);
  dev.total =
    etlDevMonthly * etlDevMonths +
    sqlDevMonthly * sqlDevMonths +
    biDevMonthly * biDevMonths;

  return {
    prod,
    dev,
    monthly: prod.monthly + dev.monthly,
    total: prod.total + dev.total,
  };
}

// Kept for spots that only need a single total (backward compat).
// Returns the multi-month total cost.
export function useCaseMonthlyCost(uc: UseCase, region: string): number {
  return useCaseCost(uc, region).total;
}

export function useCaseEnabledWorkloads(uc: UseCase): WorkloadKind[] {
  return WORKLOAD_KINDS.filter((k) => uc.workloads[k].enabled);
}

export function useCaseSizedWorkloads(uc: UseCase): WorkloadKind[] {
  return WORKLOAD_KINDS.filter((k) => {
    const w = uc.workloads[k];
    if (!w.enabled) return false;
    if (k === "etl") return !!w.etlResult;
    if (k === "sql") return !!w.sqlResult;
    if (k === "bi") return !!(w.biLiveResult || w.biDailyResult);
    return false;
  });
}
