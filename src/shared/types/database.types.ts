export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type AppRole = 'user' | 'admin';
export type WorkModel = 'presencial' | 'hibrido' | 'remoto';
export type ApplicationStatus =
  | 'rascunho'
  | 'curriculo_gerado'
  | 'curriculo_enviado'
  | 'triagem_inicial'
  | 'contato_rh'
  | 'entrevista_tecnica'
  | 'entrevista_gestor'
  | 'aguardando_retorno'
  | 'aprovado'
  | 'reprovado'
  | 'vaga_encerrada'
  | 'desistencia';

export type FactType =
  | 'experience'
  | 'education'
  | 'certification'
  | 'skill'
  | 'project'
  | 'language'
  | 'personal_info';

export type DailyRadarRunStatus = 'running' | 'completed' | 'failed';
export type RadarFitCategory = 'aderente' | 'adaptavel' | 'baixa_aderencia';
export type RadarTriageStatus = 'nova' | 'salva_kanban' | 'descartada';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string;
          target_role: string | null;
          phone: string | null;
          city: string | null;
          age: string | null;
          linkedin_url: string | null;
          github_url: string | null;
          is_active: boolean;
          must_change_password: boolean;
          daily_ai_quota: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name: string;
          target_role?: string | null;
          phone?: string | null;
          city?: string | null;
          age?: string | null;
          linkedin_url?: string | null;
          github_url?: string | null;
          is_active?: boolean;
          must_change_password?: boolean;
          daily_ai_quota?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
        Relationships: [];
      };
      user_roles: {
        Row: {
          user_id: string;
          role: AppRole;
        };
        Insert: {
          user_id: string;
          role?: AppRole;
        };
        Update: Partial<Database['public']['Tables']['user_roles']['Insert']>;
        Relationships: [];
      };
      master_facts: {
        Row: {
          id: string;
          user_id: string;
          type: FactType;
          data: Json;
          source_resume_id: string | null;
          position: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type: FactType;
          data: Json;
          source_resume_id?: string | null;
          position?: number;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['master_facts']['Insert']>;
        Relationships: [];
      };
      companies: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          website: string | null;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          website?: string | null;
          notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['companies']['Insert']>;
        Relationships: [];
      };
      jobs: {
        Row: {
          id: string;
          user_id: string;
          company_id: string | null;
          title: string;
          source_url: string | null;
          raw_description: string;
          analysis: Json | null;
          is_open: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          company_id?: string | null;
          title: string;
          source_url?: string | null;
          raw_description: string;
          analysis?: Json | null;
          is_open?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['jobs']['Insert']>;
        Relationships: [];
      };
      job_applications: {
        Row: {
          id: string;
          user_id: string;
          job_id: string;
          recruiter_id: string | null;
          status: ApplicationStatus;
          match_overall: number | null;
          match_technical: number | null;
          match_behavioral: number | null;
          salary_range_min: number | null;
          salary_range_max: number | null;
          salary_offered: number | null;
          work_schedule: string | null;
          work_model: WorkModel | null;
          benefits: string | null;
          notes: string | null;
          applied_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          job_id: string;
          recruiter_id?: string | null;
          status?: ApplicationStatus;
          match_overall?: number | null;
          match_technical?: number | null;
          match_behavioral?: number | null;
          salary_range_min?: number | null;
          salary_range_max?: number | null;
          salary_offered?: number | null;
          work_schedule?: string | null;
          work_model?: WorkModel | null;
          benefits?: string | null;
          notes?: string | null;
          applied_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['job_applications']['Insert']>;
        Relationships: [];
      };
      resume_versions: {
        Row: {
          id: string;
          user_id: string;
          application_id: string | null;
          template_id: string | null;
          version: number;
          content: Json;
          pdf_path: string | null;
          ats_score: number | null;
          validation_report: Json | null;
          status: string;
          was_sent: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          application_id?: string | null;
          template_id?: string | null;
          version?: number;
          content: Json;
          pdf_path?: string | null;
          ats_score?: number | null;
          validation_report?: Json | null;
          status?: string;
          was_sent?: boolean;
          created_at?: string;
        };
        Update: Partial<Database['public']['Tables']['resume_versions']['Insert']>;
        Relationships: [];
      };
      email_logs: {
        Row: {
          id: string;
          user_id: string;
          application_id: string | null;
          resume_version_id: string | null;
          to_email: string;
          subject: string;
          body: string;
          status: string;
          error: string | null;
          graph_message_id: string | null;
          sent_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          application_id?: string | null;
          resume_version_id?: string | null;
          to_email: string;
          subject: string;
          body: string;
          status: string;
          error?: string | null;
          graph_message_id?: string | null;
          sent_at?: string;
        };
        Update: Partial<Database['public']['Tables']['email_logs']['Insert']>;
        Relationships: [];
      };
      daily_job_radar_runs: {
        Row: {
          id: string;
          user_id: string;
          run_date: string;
          status: DailyRadarRunStatus;
          source: string;
          error_message: string | null;
          started_at: string;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          run_date: string;
          status: DailyRadarRunStatus;
          source?: string;
          error_message?: string | null;
          started_at?: string;
          finished_at?: string | null;
        };
        Update: Partial<Database['public']['Tables']['daily_job_radar_runs']['Insert']>;
        Relationships: [];
      };
      daily_job_radar_items: {
        Row: {
          id: string;
          user_id: string;
          run_id: string | null;
          source: string;
          external_id: string;
          fingerprint: string;
          title: string;
          company_name: string;
          location_raw: string;
          work_model: WorkModel;
          is_brasilia_df: boolean;
          summary_snippet: string;
          source_url: string;
          published_at: string | null;
          expires_at: string | null;
          direct_fit_score: number;
          adaptability_score: number;
          fit_category: RadarFitCategory;
          matched_facts: string[];
          adaptability_notes: string;
          triage_status: RadarTriageStatus;
          linked_application_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          run_id?: string | null;
          source?: string;
          external_id: string;
          fingerprint: string;
          title: string;
          company_name: string;
          location_raw: string;
          work_model: WorkModel;
          is_brasilia_df?: boolean;
          summary_snippet: string;
          source_url: string;
          published_at?: string | null;
          expires_at?: string | null;
          direct_fit_score: number;
          adaptability_score: number;
          fit_category: RadarFitCategory;
          matched_facts?: string[];
          adaptability_notes?: string;
          triage_status?: RadarTriageStatus;
          linked_application_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['daily_job_radar_items']['Insert']>;
        Relationships: [];
      };
      ai_daily_usage: {
        Row: {
          user_id: string;
          usage_date: string;
          used_count: number;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          usage_date?: string;
          used_count?: number;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['ai_daily_usage']['Insert']>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Enums: {
      app_role: AppRole;
      work_model: WorkModel;
      application_status: ApplicationStatus;
      fact_type: FactType;
    };
    Functions: {
      save_radar_application: {
        Args: { p_radar_item_id: string };
        Returns: Database['public']['Tables']['job_applications']['Row'];
      };
      save_application_resume: {
        Args: {
          p_application_id: string;
          p_description: string;
          p_source_url: string | null;
          p_analysis: Json;
          p_resume: Json;
          p_validation_report: Json;
        };
        Returns: Database['public']['Tables']['job_applications']['Row'];
      };
      is_supervisor: {
        Args: { uid: string };
        Returns: boolean;
      };
      consume_ai_quota: {
        Args: { p_user_id: string };
        Returns: {
          allowed: boolean;
          used_count: number;
          daily_limit: number;
          remaining: number;
        }[];
      };
      save_master_profile: {
        Args: { p_profile: Json };
        Returns: undefined;
      };
      clear_must_change_password: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
    };
  };
}
