import { useQuery, useSuspenseQuery, useMutation } from "@tanstack/react-query";
import type { UseQueryOptions, UseSuspenseQueryOptions, UseMutationOptions } from "@tanstack/react-query";
export class ApiError extends Error {
    status: number;
    statusText: string;
    body: unknown;
    constructor(status: number, statusText: string, body: unknown){
        super(`HTTP ${status}: ${statusText}`);
        this.name = "ApiError";
        this.status = status;
        this.statusText = statusText;
        this.body = body;
    }
}
export interface BiDailyInputs {
    annual_data_growth_pct?: number;
    daily_reports: number;
    data_per_refresh_gb: number;
    days_per_month: number;
    months?: number;
    refresh_minutes_per_report: number;
    region?: string;
}
export interface BiDailyOut {
    annual_data_growth_pct: number;
    aws_driver_hourly_usd: number;
    aws_monthly: number;
    aws_workers_hourly_usd: number;
    barclays_discount: number;
    cost_per_hour_per_cluster: number;
    daily_reports: number;
    dbu_monthly: number;
    dbu_per_hour_per_cluster: number;
    driver_instance: string;
    final_month_cost: number;
    list_dbu_price: number;
    monthly_cost: number;
    monthly_growth_factor: number;
    months: number;
    num_clusters: number;
    refresh_minutes_per_report: number;
    total_cost: number;
    total_refresh_hours_per_day: number;
    warehouse_size: "small" | "medium" | "large" | "4x-large";
    warehouse_size_label: string;
    workers_per_cluster: number;
}
export interface ComplexValue {
    display?: string | null;
    primary?: boolean | null;
    ref?: string | null;
    type?: string | null;
    value?: string | null;
}
export interface EtlDevSizingIn {
    days_per_month: number;
    developers: number;
    hours_per_day: number;
    months?: number;
    region?: string;
}
export interface EtlDevSizingOut {
    aws_hourly_per_node: number;
    aws_monthly: number;
    cluster_dbu_per_hour: number;
    dbus_per_month: number;
    developers: number;
    monthly_cost: number;
    monthly_dbu_cost: number;
    months: number;
    num_clusters: number;
    total_cost: number;
    total_dbu_cost: number;
    total_dbu_per_hour: number;
    workers_per_cluster: number;
}
export interface EtlSizingIn {
    annual_data_growth_pct?: number;
    complexity: "simple" | "medium" | "complex";
    input_gb: number;
    jobs_per_day: number;
    months?: number;
    production_days_per_month: number;
    region?: string;
    runtime_sla_minutes?: number | null;
}
export interface EtlSizingOut {
    annual_data_growth_pct: number;
    aws_hourly_per_node: number;
    aws_monthly: number;
    chosen_workers: number;
    cluster_dbu_per_hour: number;
    complexity_seconds: number;
    dbu_monthly: number;
    dbus_per_month: number;
    dbus_per_run: number;
    final_month_cost: number;
    input_mb: number;
    iterations: number;
    monthly_cost: number;
    monthly_growth_factor: number;
    months: number;
    partitions: number;
    runtime_hours: number;
    runtime_minutes: number;
    spark_slots: number;
    target_minutes: number;
    target_minutes_source: "user_sla" | "default_by_complexity";
    total_cost: number;
}
export interface ExportRequest {
    region?: string;
    use_cases: ExportUseCase[];
}
export interface ExportUseCase {
    aiml_enabled?: boolean;
    aiml_serving_enabled?: boolean;
    aiml_serving_inputs?: ModelServingIn | null;
    aiml_training_enabled?: boolean;
    aiml_training_inputs?: ModelTrainingIn | null;
    bi_daily_enabled?: boolean;
    bi_daily_inputs?: BiDailyInputs | null;
    bi_dev_enabled?: boolean;
    bi_dev_inputs?: SqlDevSizingIn | null;
    bi_enabled?: boolean;
    bi_live_enabled?: boolean;
    bi_live_inputs?: SqlSizingIn | null;
    etl_dev_enabled?: boolean;
    etl_dev_inputs?: EtlDevSizingIn | null;
    etl_enabled?: boolean;
    etl_inputs?: EtlSizingIn | null;
    name: string;
    region?: string | null;
    sql_dev_enabled?: boolean;
    sql_dev_inputs?: SqlDevSizingIn | null;
    sql_enabled?: boolean;
    sql_inputs?: SqlSizingIn | null;
}
export interface HTTPValidationError {
    detail?: ValidationError[];
}
export interface ModelServingIn {
    compute?: "cpu" | "gpu";
    days_per_month?: number;
    latency_per_record_sec?: number;
    mode?: "realtime" | "batch";
    model_execution_latency_sec?: number;
    model_size_gb?: number | null;
    months?: number;
    queries_per_second?: number;
    records_per_run?: number;
    region?: string;
    runs_per_month?: number;
    scale_to_zero?: boolean;
    uptime_hours_per_day?: number;
}
export interface ModelServingOut {
    avg_concurrency: number;
    batch_runs_per_month: number;
    batch_runtime_hours_per_month: number;
    batch_runtime_hours_per_run: number;
    billable_hours_per_day: number;
    compute: "cpu" | "gpu";
    cost_per_hour: number;
    dbu_monthly: number;
    dbu_per_hour: number;
    list_dbu_price: number;
    max_concurrency: number;
    min_concurrency: number;
    mode: "realtime" | "batch";
    monthly_cost: number;
    months: number;
    tier: "small" | "medium" | "large" | "xl" | "2xl";
    tier_label: string;
    total_cost: number;
}
export interface ModelTrainingIn {
    cpu_tier?: "small" | "medium" | "large" | null;
    gpu_tier?: "small" | "medium" | "large" | null;
    hours_per_run?: number | null;
    model_type?: "classical" | "deep_learning" | "llm_finetune" | "embeddings";
    num_models?: number;
    region?: string;
    retrain_cadence?: "continuous" | "daily" | "weekly" | "monthly" | "quarterly" | "once";
    training_compute?: "cpu" | "gpu";
    training_data_gb_per_model?: number;
    training_period_months?: number;
}
export interface ModelTrainingOut {
    aws_hourly_per_unit: number;
    aws_monthly: number;
    compute_model: string;
    cost_per_hour_per_unit: number;
    dbu_monthly: number;
    dbu_per_hour_per_unit: number;
    hours_per_run: number;
    hours_per_run_source: "user" | "auto";
    instance_family: string;
    list_dbu_price: number;
    model_type: "classical" | "deep_learning" | "llm_finetune" | "embeddings";
    monthly_cost: number;
    months: number;
    num_models: number;
    retrain_cadence: "continuous" | "daily" | "weekly" | "monthly" | "quarterly" | "once";
    runs_per_month: number;
    tier: string;
    tier_label: string;
    total_cost: number;
    training_compute: "cpu" | "gpu";
    training_data_gb_per_model: number;
    units_per_run: number;
}
export interface Name {
    family_name?: string | null;
    given_name?: string | null;
}
export interface SqlDevSizingIn {
    data_per_query_gb: number;
    days_per_month: number;
    developers: number;
    hours_per_day: number;
    months?: number;
    region?: string;
}
export interface SqlDevSizingOut {
    aws_driver_hourly_usd: number;
    aws_monthly: number;
    aws_workers_hourly_usd: number;
    barclays_discount: number;
    cost_per_hour_per_cluster: number;
    dbu_monthly: number;
    dbu_per_hour_per_cluster: number;
    developers: number;
    driver_instance: string;
    list_dbu_price: number;
    monthly_cost: number;
    months: number;
    num_clusters: number;
    total_cost: number;
    warehouse_size: "small" | "medium" | "large" | "4x-large";
    warehouse_size_label: string;
    workers_per_cluster: number;
}
export interface SqlSizingIn {
    annual_data_growth_pct?: number;
    data_per_query_gb: number;
    days_per_month: number;
    months?: number;
    region?: string;
    uptime_hours_per_day: number;
    users: number;
}
export interface SqlSizingOut {
    annual_data_growth_pct: number;
    aws_driver_hourly_usd: number;
    aws_monthly: number;
    aws_workers_hourly_usd: number;
    barclays_discount: number;
    concurrent_users: number;
    cost_per_hour_per_cluster: number;
    dbu_monthly: number;
    dbu_per_hour_per_cluster: number;
    driver_instance: string;
    hours_per_day: number;
    list_dbu_price: number;
    monthly_cost: number;
    monthly_costs: number[];
    monthly_growth_factor: number;
    monthly_sizes: ("small" | "medium" | "large" | "4x-large")[];
    months: number;
    num_clusters: number;
    total_cost: number;
    warehouse_size: "small" | "medium" | "large" | "4x-large";
    warehouse_size_label: string;
    workers_per_cluster: number;
}
export interface UseCaseIn {
    id?: string | null;
    name: string;
    region?: string | null;
    workloads: Record<string, unknown>;
}
export interface UseCaseList {
    use_cases: UseCaseOut[];
}
export interface UseCaseOut {
    created_at: string;
    id: string;
    name: string;
    region: string;
    updated_at: string;
    workloads: Record<string, unknown>;
}
export interface User {
    active?: boolean | null;
    display_name?: string | null;
    emails?: ComplexValue[] | null;
    entitlements?: ComplexValue[] | null;
    external_id?: string | null;
    groups?: ComplexValue[] | null;
    id?: string | null;
    name?: Name | null;
    roles?: ComplexValue[] | null;
    schemas?: UserSchema[] | null;
    user_name?: string | null;
}
export const UserSchema = {
    "urn:ietf:params:scim:schemas:core:2.0:User": "urn:ietf:params:scim:schemas:core:2.0:User",
    "urn:ietf:params:scim:schemas:extension:workspace:2.0:User": "urn:ietf:params:scim:schemas:extension:workspace:2.0:User"
} as const;
export type UserSchema = typeof UserSchema[keyof typeof UserSchema];
export interface UserSettingsIn {
    has_seeded_example?: boolean | null;
    region?: string | null;
}
export interface UserSettingsOut {
    has_seeded_example: boolean;
    region: string;
}
export interface ValidationError {
    ctx?: Record<string, unknown>;
    input?: unknown;
    loc: (string | number)[];
    msg: string;
    type: string;
}
export interface VersionOut {
    brand_name?: string;
    version: string;
}
export const estimateModelServing = async (data: ModelServingIn, options?: RequestInit): Promise<{
    data: ModelServingOut;
}> =>{
    const res = await fetch("/api/aiml/serve-size", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useEstimateModelServing(options?: {
    mutation?: UseMutationOptions<{
        data: ModelServingOut;
    }, ApiError, ModelServingIn>;
}) {
    return useMutation({
        mutationFn: (data)=>estimateModelServing(data),
        ...options?.mutation
    });
}
export const estimateModelTraining = async (data: ModelTrainingIn, options?: RequestInit): Promise<{
    data: ModelTrainingOut;
}> =>{
    const res = await fetch("/api/aiml/train-size", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useEstimateModelTraining(options?: {
    mutation?: UseMutationOptions<{
        data: ModelTrainingOut;
    }, ApiError, ModelTrainingIn>;
}) {
    return useMutation({
        mutationFn: (data)=>estimateModelTraining(data),
        ...options?.mutation
    });
}
export const estimateBiDaily = async (data: BiDailyInputs, options?: RequestInit): Promise<{
    data: BiDailyOut;
}> =>{
    const res = await fetch("/api/bi/daily-size", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useEstimateBiDaily(options?: {
    mutation?: UseMutationOptions<{
        data: BiDailyOut;
    }, ApiError, BiDailyInputs>;
}) {
    return useMutation({
        mutationFn: (data)=>estimateBiDaily(data),
        ...options?.mutation
    });
}
export interface CurrentUserParams {
    "X-Forwarded-Host"?: string | null;
    "X-Forwarded-Preferred-Username"?: string | null;
    "X-Forwarded-User"?: string | null;
    "X-Forwarded-Email"?: string | null;
    "X-Request-Id"?: string | null;
    "X-Forwarded-Access-Token"?: string | null;
}
export const currentUser = async (params?: CurrentUserParams, options?: RequestInit): Promise<{
    data: User;
}> =>{
    const res = await fetch("/api/current-user", {
        ...options,
        method: "GET",
        headers: {
            ...(params?.["X-Forwarded-Host"] != null && {
                "X-Forwarded-Host": params["X-Forwarded-Host"]
            }),
            ...(params?.["X-Forwarded-Preferred-Username"] != null && {
                "X-Forwarded-Preferred-Username": params["X-Forwarded-Preferred-Username"]
            }),
            ...(params?.["X-Forwarded-User"] != null && {
                "X-Forwarded-User": params["X-Forwarded-User"]
            }),
            ...(params?.["X-Forwarded-Email"] != null && {
                "X-Forwarded-Email": params["X-Forwarded-Email"]
            }),
            ...(params?.["X-Request-Id"] != null && {
                "X-Request-Id": params["X-Request-Id"]
            }),
            ...(params?.["X-Forwarded-Access-Token"] != null && {
                "X-Forwarded-Access-Token": params["X-Forwarded-Access-Token"]
            }),
            ...options?.headers
        }
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export const currentUserKey = (params?: CurrentUserParams)=>{
    return [
        "/api/current-user",
        params
    ] as const;
};
export function useCurrentUser<TData = {
    data: User;
}>(options?: {
    params?: CurrentUserParams;
    query?: Omit<UseQueryOptions<{
        data: User;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useQuery({
        queryKey: currentUserKey(options?.params),
        queryFn: ()=>currentUser(options?.params),
        ...options?.query
    });
}
export function useCurrentUserSuspense<TData = {
    data: User;
}>(options?: {
    params?: CurrentUserParams;
    query?: Omit<UseSuspenseQueryOptions<{
        data: User;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useSuspenseQuery({
        queryKey: currentUserKey(options?.params),
        queryFn: ()=>currentUser(options?.params),
        ...options?.query
    });
}
export const estimateEtlDev = async (data: EtlDevSizingIn, options?: RequestInit): Promise<{
    data: EtlDevSizingOut;
}> =>{
    const res = await fetch("/api/etl/dev-size", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useEstimateEtlDev(options?: {
    mutation?: UseMutationOptions<{
        data: EtlDevSizingOut;
    }, ApiError, EtlDevSizingIn>;
}) {
    return useMutation({
        mutationFn: (data)=>estimateEtlDev(data),
        ...options?.mutation
    });
}
export const estimateEtl = async (data: EtlSizingIn, options?: RequestInit): Promise<{
    data: EtlSizingOut;
}> =>{
    const res = await fetch("/api/etl/size", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useEstimateEtl(options?: {
    mutation?: UseMutationOptions<{
        data: EtlSizingOut;
    }, ApiError, EtlSizingIn>;
}) {
    return useMutation({
        mutationFn: (data)=>estimateEtl(data),
        ...options?.mutation
    });
}
export const exportXlsx = async (data: ExportRequest, options?: RequestInit): Promise<{
    data: unknown;
}> =>{
    const res = await fetch("/api/export/xlsx", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useExportXlsx(options?: {
    mutation?: UseMutationOptions<{
        data: unknown;
    }, ApiError, ExportRequest>;
}) {
    return useMutation({
        mutationFn: (data)=>exportXlsx(data),
        ...options?.mutation
    });
}
export const estimateSqlDev = async (data: SqlDevSizingIn, options?: RequestInit): Promise<{
    data: SqlDevSizingOut;
}> =>{
    const res = await fetch("/api/sql/dev-size", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useEstimateSqlDev(options?: {
    mutation?: UseMutationOptions<{
        data: SqlDevSizingOut;
    }, ApiError, SqlDevSizingIn>;
}) {
    return useMutation({
        mutationFn: (data)=>estimateSqlDev(data),
        ...options?.mutation
    });
}
export const estimateSql = async (data: SqlSizingIn, options?: RequestInit): Promise<{
    data: SqlSizingOut;
}> =>{
    const res = await fetch("/api/sql/size", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useEstimateSql(options?: {
    mutation?: UseMutationOptions<{
        data: SqlSizingOut;
    }, ApiError, SqlSizingIn>;
}) {
    return useMutation({
        mutationFn: (data)=>estimateSql(data),
        ...options?.mutation
    });
}
export interface ListUseCasesParams {
    "X-Forwarded-Host"?: string | null;
    "X-Forwarded-Preferred-Username"?: string | null;
    "X-Forwarded-User"?: string | null;
    "X-Forwarded-Email"?: string | null;
    "X-Request-Id"?: string | null;
    "X-Forwarded-Access-Token"?: string | null;
}
export const listUseCases = async (params?: ListUseCasesParams, options?: RequestInit): Promise<{
    data: UseCaseList;
}> =>{
    const res = await fetch("/api/use-cases", {
        ...options,
        method: "GET",
        headers: {
            ...(params?.["X-Forwarded-Host"] != null && {
                "X-Forwarded-Host": params["X-Forwarded-Host"]
            }),
            ...(params?.["X-Forwarded-Preferred-Username"] != null && {
                "X-Forwarded-Preferred-Username": params["X-Forwarded-Preferred-Username"]
            }),
            ...(params?.["X-Forwarded-User"] != null && {
                "X-Forwarded-User": params["X-Forwarded-User"]
            }),
            ...(params?.["X-Forwarded-Email"] != null && {
                "X-Forwarded-Email": params["X-Forwarded-Email"]
            }),
            ...(params?.["X-Request-Id"] != null && {
                "X-Request-Id": params["X-Request-Id"]
            }),
            ...(params?.["X-Forwarded-Access-Token"] != null && {
                "X-Forwarded-Access-Token": params["X-Forwarded-Access-Token"]
            }),
            ...options?.headers
        }
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export const listUseCasesKey = (params?: ListUseCasesParams)=>{
    return [
        "/api/use-cases",
        params
    ] as const;
};
export function useListUseCases<TData = {
    data: UseCaseList;
}>(options?: {
    params?: ListUseCasesParams;
    query?: Omit<UseQueryOptions<{
        data: UseCaseList;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useQuery({
        queryKey: listUseCasesKey(options?.params),
        queryFn: ()=>listUseCases(options?.params),
        ...options?.query
    });
}
export function useListUseCasesSuspense<TData = {
    data: UseCaseList;
}>(options?: {
    params?: ListUseCasesParams;
    query?: Omit<UseSuspenseQueryOptions<{
        data: UseCaseList;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useSuspenseQuery({
        queryKey: listUseCasesKey(options?.params),
        queryFn: ()=>listUseCases(options?.params),
        ...options?.query
    });
}
export interface CreateUseCaseParams {
    "X-Forwarded-Host"?: string | null;
    "X-Forwarded-Preferred-Username"?: string | null;
    "X-Forwarded-User"?: string | null;
    "X-Forwarded-Email"?: string | null;
    "X-Request-Id"?: string | null;
    "X-Forwarded-Access-Token"?: string | null;
}
export const createUseCase = async (data: UseCaseIn, params?: CreateUseCaseParams, options?: RequestInit): Promise<{
    data: UseCaseOut;
}> =>{
    const res = await fetch("/api/use-cases", {
        ...options,
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            ...(params?.["X-Forwarded-Host"] != null && {
                "X-Forwarded-Host": params["X-Forwarded-Host"]
            }),
            ...(params?.["X-Forwarded-Preferred-Username"] != null && {
                "X-Forwarded-Preferred-Username": params["X-Forwarded-Preferred-Username"]
            }),
            ...(params?.["X-Forwarded-User"] != null && {
                "X-Forwarded-User": params["X-Forwarded-User"]
            }),
            ...(params?.["X-Forwarded-Email"] != null && {
                "X-Forwarded-Email": params["X-Forwarded-Email"]
            }),
            ...(params?.["X-Request-Id"] != null && {
                "X-Request-Id": params["X-Request-Id"]
            }),
            ...(params?.["X-Forwarded-Access-Token"] != null && {
                "X-Forwarded-Access-Token": params["X-Forwarded-Access-Token"]
            }),
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useCreateUseCase(options?: {
    mutation?: UseMutationOptions<{
        data: UseCaseOut;
    }, ApiError, {
        params: CreateUseCaseParams;
        data: UseCaseIn;
    }>;
}) {
    return useMutation({
        mutationFn: (vars)=>createUseCase(vars.data, vars.params),
        ...options?.mutation
    });
}
export interface UpdateUseCaseParams {
    use_case_id: string;
    "X-Forwarded-Host"?: string | null;
    "X-Forwarded-Preferred-Username"?: string | null;
    "X-Forwarded-User"?: string | null;
    "X-Forwarded-Email"?: string | null;
    "X-Request-Id"?: string | null;
    "X-Forwarded-Access-Token"?: string | null;
}
export const updateUseCase = async (params: UpdateUseCaseParams, data: UseCaseIn, options?: RequestInit): Promise<{
    data: UseCaseOut;
}> =>{
    const res = await fetch(`/api/use-cases/${params.use_case_id}`, {
        ...options,
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
            ...(params?.["X-Forwarded-Host"] != null && {
                "X-Forwarded-Host": params["X-Forwarded-Host"]
            }),
            ...(params?.["X-Forwarded-Preferred-Username"] != null && {
                "X-Forwarded-Preferred-Username": params["X-Forwarded-Preferred-Username"]
            }),
            ...(params?.["X-Forwarded-User"] != null && {
                "X-Forwarded-User": params["X-Forwarded-User"]
            }),
            ...(params?.["X-Forwarded-Email"] != null && {
                "X-Forwarded-Email": params["X-Forwarded-Email"]
            }),
            ...(params?.["X-Request-Id"] != null && {
                "X-Request-Id": params["X-Request-Id"]
            }),
            ...(params?.["X-Forwarded-Access-Token"] != null && {
                "X-Forwarded-Access-Token": params["X-Forwarded-Access-Token"]
            }),
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useUpdateUseCase(options?: {
    mutation?: UseMutationOptions<{
        data: UseCaseOut;
    }, ApiError, {
        params: UpdateUseCaseParams;
        data: UseCaseIn;
    }>;
}) {
    return useMutation({
        mutationFn: (vars)=>updateUseCase(vars.params, vars.data),
        ...options?.mutation
    });
}
export interface DeleteUseCaseParams {
    use_case_id: string;
    "X-Forwarded-Host"?: string | null;
    "X-Forwarded-Preferred-Username"?: string | null;
    "X-Forwarded-User"?: string | null;
    "X-Forwarded-Email"?: string | null;
    "X-Request-Id"?: string | null;
    "X-Forwarded-Access-Token"?: string | null;
}
export const deleteUseCase = async (params: DeleteUseCaseParams, options?: RequestInit): Promise<{
    data: Record<string, boolean>;
}> =>{
    const res = await fetch(`/api/use-cases/${params.use_case_id}`, {
        ...options,
        method: "DELETE",
        headers: {
            ...(params?.["X-Forwarded-Host"] != null && {
                "X-Forwarded-Host": params["X-Forwarded-Host"]
            }),
            ...(params?.["X-Forwarded-Preferred-Username"] != null && {
                "X-Forwarded-Preferred-Username": params["X-Forwarded-Preferred-Username"]
            }),
            ...(params?.["X-Forwarded-User"] != null && {
                "X-Forwarded-User": params["X-Forwarded-User"]
            }),
            ...(params?.["X-Forwarded-Email"] != null && {
                "X-Forwarded-Email": params["X-Forwarded-Email"]
            }),
            ...(params?.["X-Request-Id"] != null && {
                "X-Request-Id": params["X-Request-Id"]
            }),
            ...(params?.["X-Forwarded-Access-Token"] != null && {
                "X-Forwarded-Access-Token": params["X-Forwarded-Access-Token"]
            }),
            ...options?.headers
        }
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useDeleteUseCase(options?: {
    mutation?: UseMutationOptions<{
        data: Record<string, boolean>;
    }, ApiError, {
        params: DeleteUseCaseParams;
    }>;
}) {
    return useMutation({
        mutationFn: (vars)=>deleteUseCase(vars.params),
        ...options?.mutation
    });
}
export interface GetUserSettingsParams {
    "X-Forwarded-Host"?: string | null;
    "X-Forwarded-Preferred-Username"?: string | null;
    "X-Forwarded-User"?: string | null;
    "X-Forwarded-Email"?: string | null;
    "X-Request-Id"?: string | null;
    "X-Forwarded-Access-Token"?: string | null;
}
export const getUserSettings = async (params?: GetUserSettingsParams, options?: RequestInit): Promise<{
    data: UserSettingsOut;
}> =>{
    const res = await fetch("/api/user-settings", {
        ...options,
        method: "GET",
        headers: {
            ...(params?.["X-Forwarded-Host"] != null && {
                "X-Forwarded-Host": params["X-Forwarded-Host"]
            }),
            ...(params?.["X-Forwarded-Preferred-Username"] != null && {
                "X-Forwarded-Preferred-Username": params["X-Forwarded-Preferred-Username"]
            }),
            ...(params?.["X-Forwarded-User"] != null && {
                "X-Forwarded-User": params["X-Forwarded-User"]
            }),
            ...(params?.["X-Forwarded-Email"] != null && {
                "X-Forwarded-Email": params["X-Forwarded-Email"]
            }),
            ...(params?.["X-Request-Id"] != null && {
                "X-Request-Id": params["X-Request-Id"]
            }),
            ...(params?.["X-Forwarded-Access-Token"] != null && {
                "X-Forwarded-Access-Token": params["X-Forwarded-Access-Token"]
            }),
            ...options?.headers
        }
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export const getUserSettingsKey = (params?: GetUserSettingsParams)=>{
    return [
        "/api/user-settings",
        params
    ] as const;
};
export function useGetUserSettings<TData = {
    data: UserSettingsOut;
}>(options?: {
    params?: GetUserSettingsParams;
    query?: Omit<UseQueryOptions<{
        data: UserSettingsOut;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useQuery({
        queryKey: getUserSettingsKey(options?.params),
        queryFn: ()=>getUserSettings(options?.params),
        ...options?.query
    });
}
export function useGetUserSettingsSuspense<TData = {
    data: UserSettingsOut;
}>(options?: {
    params?: GetUserSettingsParams;
    query?: Omit<UseSuspenseQueryOptions<{
        data: UserSettingsOut;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useSuspenseQuery({
        queryKey: getUserSettingsKey(options?.params),
        queryFn: ()=>getUserSettings(options?.params),
        ...options?.query
    });
}
export interface UpdateUserSettingsParams {
    "X-Forwarded-Host"?: string | null;
    "X-Forwarded-Preferred-Username"?: string | null;
    "X-Forwarded-User"?: string | null;
    "X-Forwarded-Email"?: string | null;
    "X-Request-Id"?: string | null;
    "X-Forwarded-Access-Token"?: string | null;
}
export const updateUserSettings = async (data: UserSettingsIn, params?: UpdateUserSettingsParams, options?: RequestInit): Promise<{
    data: UserSettingsOut;
}> =>{
    const res = await fetch("/api/user-settings", {
        ...options,
        method: "PUT",
        headers: {
            "Content-Type": "application/json",
            ...(params?.["X-Forwarded-Host"] != null && {
                "X-Forwarded-Host": params["X-Forwarded-Host"]
            }),
            ...(params?.["X-Forwarded-Preferred-Username"] != null && {
                "X-Forwarded-Preferred-Username": params["X-Forwarded-Preferred-Username"]
            }),
            ...(params?.["X-Forwarded-User"] != null && {
                "X-Forwarded-User": params["X-Forwarded-User"]
            }),
            ...(params?.["X-Forwarded-Email"] != null && {
                "X-Forwarded-Email": params["X-Forwarded-Email"]
            }),
            ...(params?.["X-Request-Id"] != null && {
                "X-Request-Id": params["X-Request-Id"]
            }),
            ...(params?.["X-Forwarded-Access-Token"] != null && {
                "X-Forwarded-Access-Token": params["X-Forwarded-Access-Token"]
            }),
            ...options?.headers
        },
        body: JSON.stringify(data)
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export function useUpdateUserSettings(options?: {
    mutation?: UseMutationOptions<{
        data: UserSettingsOut;
    }, ApiError, {
        params: UpdateUserSettingsParams;
        data: UserSettingsIn;
    }>;
}) {
    return useMutation({
        mutationFn: (vars)=>updateUserSettings(vars.data, vars.params),
        ...options?.mutation
    });
}
export const version = async (options?: RequestInit): Promise<{
    data: VersionOut;
}> =>{
    const res = await fetch("/api/version", {
        ...options,
        method: "GET"
    });
    if (!res.ok) {
        const body = await res.text();
        let parsed: unknown;
        try {
            parsed = JSON.parse(body);
        } catch  {
            parsed = body;
        }
        throw new ApiError(res.status, res.statusText, parsed);
    }
    return {
        data: await res.json()
    };
};
export const versionKey = ()=>{
    return [
        "/api/version"
    ] as const;
};
export function useVersion<TData = {
    data: VersionOut;
}>(options?: {
    query?: Omit<UseQueryOptions<{
        data: VersionOut;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useQuery({
        queryKey: versionKey(),
        queryFn: ()=>version(),
        ...options?.query
    });
}
export function useVersionSuspense<TData = {
    data: VersionOut;
}>(options?: {
    query?: Omit<UseSuspenseQueryOptions<{
        data: VersionOut;
    }, ApiError, TData>, "queryKey" | "queryFn">;
}) {
    return useSuspenseQuery({
        queryKey: versionKey(),
        queryFn: ()=>version(),
        ...options?.query
    });
}
