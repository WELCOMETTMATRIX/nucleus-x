export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      hive_bots: {
        Row: {
          active: boolean
          best_pos: Json
          best_score: number
          colony: number
          created_at: string
          experiments: number
          generation: number
          id: string
          name: string
          parent_id: string | null
          pos: Json
          role: string
          stagnation: number
          strategy: string
          vel: Json
        }
        Insert: {
          active?: boolean
          best_pos: Json
          best_score?: number
          colony: number
          created_at?: string
          experiments?: number
          generation?: number
          id?: string
          name: string
          parent_id?: string | null
          pos: Json
          role: string
          stagnation?: number
          strategy?: string
          vel: Json
        }
        Update: {
          active?: boolean
          best_pos?: Json
          best_score?: number
          colony?: number
          created_at?: string
          experiments?: number
          generation?: number
          id?: string
          name?: string
          parent_id?: string | null
          pos?: Json
          role?: string
          stagnation?: number
          strategy?: string
          vel?: Json
        }
        Relationships: []
      }
      hive_experiments: {
        Row: {
          bot_id: string | null
          bot_name: string | null
          colony: number
          created_at: string
          cycle: number
          id: number
          metrics: Json
          params: Json
          score: number
        }
        Insert: {
          bot_id?: string | null
          bot_name?: string | null
          colony: number
          created_at?: string
          cycle: number
          id?: number
          metrics: Json
          params: Json
          score: number
        }
        Update: {
          bot_id?: string | null
          bot_name?: string | null
          colony?: number
          created_at?: string
          cycle?: number
          id?: number
          metrics?: Json
          params?: Json
          score?: number
        }
        Relationships: []
      }
      hive_ledger: {
        Row: {
          detail: Json
          domain: string
          failures: number
          first_cycle: number
          history: Json
          key: string
          kind: string
          last_cycle: number
          links: string[]
          statement: string
          status: string
          tests: number
          updated_at: string
          variables: string[]
        }
        Insert: {
          detail?: Json
          domain?: string
          failures?: number
          first_cycle: number
          history?: Json
          key: string
          kind: string
          last_cycle: number
          links?: string[]
          statement: string
          status: string
          tests?: number
          updated_at?: string
          variables?: string[]
        }
        Update: {
          detail?: Json
          domain?: string
          failures?: number
          first_cycle?: number
          history?: Json
          key?: string
          kind?: string
          last_cycle?: number
          links?: string[]
          statement?: string
          status?: string
          tests?: number
          updated_at?: string
          variables?: string[]
        }
        Relationships: []
      }
      hive_messages: {
        Row: {
          colony: number | null
          content: string
          created_at: string
          cycle: number
          from_name: string
          from_role: string
          id: number
          kind: string
        }
        Insert: {
          colony?: number | null
          content: string
          created_at?: string
          cycle: number
          from_name: string
          from_role: string
          id?: number
          kind: string
        }
        Update: {
          colony?: number | null
          content?: string
          created_at?: string
          cycle?: number
          from_name?: string
          from_role?: string
          id?: number
          kind?: string
        }
        Relationships: []
      }
      hive_reports: {
        Row: {
          body: string
          created_at: string
          cycle: number
          data: Json
          id: number
          title: string
        }
        Insert: {
          body: string
          created_at?: string
          cycle: number
          data: Json
          id?: number
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          cycle?: number
          data?: Json
          id?: number
          title?: string
        }
        Relationships: []
      }
      hive_state: {
        Row: {
          best: Json | null
          cycle: number
          discoveries: Json
          factors: Json
          id: number
          last_error: string | null
          last_run_at: string | null
          lock_until: string
          status: string
          total_experiments: number
          updated_at: string
        }
        Insert: {
          best?: Json | null
          cycle?: number
          discoveries?: Json
          factors?: Json
          id?: number
          last_error?: string | null
          last_run_at?: string | null
          lock_until?: string
          status?: string
          total_experiments?: number
          updated_at?: string
        }
        Update: {
          best?: Json | null
          cycle?: number
          discoveries?: Json
          factors?: Json
          id?: number
          last_error?: string | null
          last_run_at?: string | null
          lock_until?: string
          status?: string
          total_experiments?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
