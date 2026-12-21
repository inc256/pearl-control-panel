export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type PlannerTable<Row, Insert, Update> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

type PlannerTaskRow = {
  id: string
  title: string
  description: string
  category: string
  department: string
  priority: string
  starts_at: string | null
  deadline: string | null
  start_time: string | null
  end_time: string | null
  instructions: string
  reviewer_id: string | null
  recurrence: string | null
  attachment_paths: string[]
  status: string
  archived_at: string | null
  created_by: string
  created_at: string
  updated_at: string
}

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      about_us: {
        Row: {
          content: string
          created_at: string
          id: string
          image_url: string | null
          order_position: number
          section_title: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          id?: string
          image_url?: string | null
          order_position?: number
          section_title: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          image_url?: string | null
          order_position?: number
          section_title?: string
          updated_at?: string
        }
        Relationships: []
      }
      blogs: {
        Row: {
          category: string | null
          content: string | null
          created_at: string
          excerpt: string | null
          id: string
          image_url: string | null
          published_at: string | null
          title: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          content?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          image_url?: string | null
          published_at?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          content?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          image_url?: string | null
          published_at?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          booking_date: string
          booking_status: string
          client_id: string
          created_at: string
          first_name: string
          id: string
          package_id: number
          payment_method: Json
          second_name: string | null
          total_amount: number
          travelers_no: number
          updated_at: string
        }
        Insert: {
          booking_date?: string
          booking_status?: string
          client_id: string
          created_at?: string
          first_name: string
          id?: string
          package_id: number
          payment_method?: Json
          second_name?: string | null
          total_amount?: number
          travelers_no?: number
          updated_at?: string
        }
        Update: {
          booking_date?: string
          booking_status?: string
          client_id?: string
          created_at?: string
          first_name?: string
          id?: string
          package_id?: number
          payment_method?: Json
          second_name?: string | null
          total_amount?: number
          travelers_no?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_package_id_fkey"
            columns: ["package_id"]
            referencedRelation: "packages"
            referencedColumns: ["id"]
          }
        ]
      }
      brand_identity: {
        Row: {
          brand_name: string
          brand_personality: string[]
          brand_rules: string[]
          brand_values: string[]
          business_objectives: string[]
          business_overview: string
          challenges: string[]
          competitors: string[]
          created_at: string
          id: number
          opportunities: string[]
          primary_audience: string[]
          primary_color: string
          primary_color_palette: string[]
          primary_logo: string
          primary_typeface: string
          secondary_audience: string[]
          secondary_color: string
          secondary_color_palette: string[]
          secondary_logo: string
          secondary_typeface: string
          slogan_motto: string
          strategies: string[]
          submark: string
          tertiary_color: string
          tertiary_typeface: string
          updated_at: string
          updated_by: string | null
          vision_mission: string
          weaknesses: string[]
        }
        Insert: {
          brand_name?: string
          brand_personality?: string[]
          brand_rules?: string[]
          brand_values?: string[]
          business_objectives?: string[]
          business_overview?: string
          challenges?: string[]
          competitors?: string[]
          created_at?: string
          id?: number
          opportunities?: string[]
          primary_audience?: string[]
          primary_color?: string
          primary_color_palette?: string[]
          primary_logo?: string
          primary_typeface?: string
          secondary_audience?: string[]
          secondary_color?: string
          secondary_color_palette?: string[]
          secondary_logo?: string
          secondary_typeface?: string
          slogan_motto?: string
          strategies?: string[]
          submark?: string
          tertiary_color?: string
          tertiary_typeface?: string
          updated_at?: string
          updated_by?: string | null
          vision_mission?: string
          weaknesses?: string[]
        }
        Update: {
          brand_name?: string
          brand_personality?: string[]
          brand_rules?: string[]
          brand_values?: string[]
          business_objectives?: string[]
          business_overview?: string
          challenges?: string[]
          competitors?: string[]
          created_at?: string
          id?: number
          opportunities?: string[]
          primary_audience?: string[]
          primary_color?: string
          primary_color_palette?: string[]
          primary_logo?: string
          primary_typeface?: string
          secondary_audience?: string[]
          secondary_color?: string
          secondary_color_palette?: string[]
          secondary_logo?: string
          secondary_typeface?: string
          slogan_motto?: string
          strategies?: string[]
          submark?: string
          tertiary_color?: string
          tertiary_typeface?: string
          updated_at?: string
          updated_by?: string | null
          vision_mission?: string
          weaknesses?: string[]
        }
        Relationships: []
      }
      graphics_templates: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          created_by: string | null
          description: string
          id: string
          preview_file_name: string
          preview_storage_path: string
          software: string
          source_file_name: string
          source_storage_path: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          preview_file_name: string
          preview_storage_path: string
          software: string
          source_file_name: string
          source_storage_path: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          preview_file_name?: string
          preview_storage_path?: string
          software?: string
          source_file_name?: string
          source_storage_path?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      booking_statuses: {
        Row: {
          created_at: string
          description: string | null
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          address: string | null
          additional_amount: number | null
          app_id: string | null
          balance: number | null
          created_at: string
          discount_amount: number | null
          first_name: string
          id: string
          national_id: string | null
          paid_amount: number | null
          package_id: number | null
          second_name: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          additional_amount?: number | null
          app_id?: string | null
          balance?: number | null
          created_at?: string
          discount_amount?: number | null
          first_name: string
          id?: string
          national_id?: string | null
          paid_amount?: number | null
          package_id?: number | null
          second_name?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          additional_amount?: number | null
          app_id?: string | null
          balance?: number | null
          created_at?: string
          discount_amount?: number | null
          first_name?: string
          id?: string
          national_id?: string | null
          paid_amount?: number | null
          package_id?: number | null
          second_name?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      contact_info: {
        Row: {
          created_at: string
          icon: string | null
          id: string
          label: string
          order_position: number
          type: string | null
          value: string
        }
        Insert: {
          created_at?: string
          icon?: string | null
          id?: string
          label: string
          order_position?: number
          type?: string | null
          value: string
        }
        Update: {
          created_at?: string
          icon?: string | null
          id?: string
          label?: string
          order_position?: number
          type?: string | null
          value?: string
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string
          first_name: string
          id: string
          last_name: string
          message: string
          phone: string | null
          subject: string
        }
        Insert: {
          created_at?: string
          email: string
          first_name: string
          id?: string
          last_name: string
          message: string
          phone?: string | null
          subject: string
        }
        Update: {
          created_at?: string
          email?: string
          first_name?: string
          id?: string
          last_name?: string
          message?: string
          phone?: string | null
          subject?: string
        }
        Relationships: []
      }
      contributions: {
        Row: {
          contribution: Json
          contribution_date: string
          created_at: string
          date_of_birth: string | null
          first_name: string
          id: string
          second_name: string | null
          total: number
          updated_at: string
        }
        Insert: {
          contribution?: Json
          contribution_date?: string
          created_at?: string
          date_of_birth?: string | null
          first_name: string
          id?: string
          second_name?: string | null
          total?: number
          updated_at?: string
        }
        Update: {
          contribution?: Json
          contribution_date?: string
          created_at?: string
          date_of_birth?: string | null
          first_name?: string
          id?: string
          second_name?: string | null
          total?: number
          updated_at?: string
        }
        Relationships: []
      }
       expenditure: {
    Row: {
      id: number;
      created_at: string;
      date: string | null;  // Added date field
      description: string | null;
      amount: number | null;
    };
    Insert: {
      id?: number;
      created_at?: string;
      date?: string | null;  // Added date field (optional)
      description?: string | null;
      amount?: number | null;
    };
    Update: {
      id?: number;
      created_at?: string;
      date?: string | null;  // Added date field (optional)
      description?: string | null;
      amount?: number | null;
    };
    Relationships: [];
  }
      faqs: {
        Row: {
          answer: string | null
          category: string | null
          created_at: string
          id: string
          question: string
          updated_at: string
        }
        Insert: {
          answer?: string | null
          category?: string | null
          created_at?: string
          id?: string
          question: string
          updated_at?: string
        }
        Update: {
          answer?: string | null
          category?: string | null
          created_at?: string
          id?: string
          question?: string
          updated_at?: string
        }
        Relationships: []
      }
      gallery: {
        Row: {
          alt_text: string | null
          category: string | null
          created_at: string
          id: string
          image_url: string
          media_type: 'image' | 'video'
          order_position: number
          title: string | null
        }
        Insert: {
          alt_text?: string | null
          category?: string | null
          created_at?: string
          id?: string
          image_url: string
          media_type?: 'image' | 'video'
          order_position?: number
          title?: string | null
        }
        Update: {
          alt_text?: string | null
          category?: string | null
          created_at?: string
          id?: string
          image_url?: string
          media_type?: 'image' | 'video'
          order_position?: number
          title?: string | null
        }
        Relationships: []
      }
      gallery_images: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          url: string
        }
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          url: string
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          url?: string
        }
        Relationships: []
      }
      hotels: {
        Row: {
          created_at: string
          id: string
          image: string | null
          location: string | null
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          image?: string | null
          location?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image?: string | null
          location?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      income: {
    Row: {
      id: number;
      created_at: string;
      date: string | null;  // Added date field
      description: string | null;
      amount: number | null;
    };
    Insert: {
      id?: number;
      created_at?: string;
      date?: string | null;  // Added date field (optional)
      description?: string | null;
      amount?: number | null;
    };
    Update: {
      id?: number;
      created_at?: string;
      date?: string | null;  // Added date field (optional)
      description?: string | null;
      amount?: number | null;
    };
    Relationships: [];
  }
      legal_documents: {
        Row: {
          category: string
          created_at: string
          created_by: string | null
          description: string
          file_name: string
          file_size: number
          id: string
          mime_type: string
          storage_path: string
          title: string
        }
        Insert: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string
          file_name: string
          file_size: number
          id?: string
          mime_type: string
          storage_path: string
          title: string
        }
        Update: {
          category?: string
          created_at?: string
          created_by?: string | null
          description?: string
          file_name?: string
          file_size?: number
          id?: string
          mime_type?: string
          storage_path?: string
          title?: string
        }
        Relationships: []
      }
      packages: {
        Row: {
          accommodations: Json
          cover_image: string | null
          created_at: string
          end_date: string | null
          flights: Json
          id: number
          includes: Json
          lectures: Json
          meals: Json
          mina_arafat: Json
          name: string | null
          price: number | null
          start_date: string | null
          transportation: Json
          type: string | null
          updated_at: string
        }
        Insert: {
          accommodations?: Json
          cover_image?: string | null
          created_at?: string
          end_date?: string | null
          flights?: Json
          id?: number
          includes?: Json
          lectures?: Json
          meals?: Json
          mina_arafat?: Json
          name?: string | null
          price?: number | null
          start_date?: string | null
          transportation?: Json
          type?: string | null
          updated_at?: string
        }
        Update: {
          accommodations?: Json
          cover_image?: string | null
          created_at?: string
          end_date?: string | null
          flights?: Json
          id?: number
          includes?: Json
          lectures?: Json
          meals?: Json
          mina_arafat?: Json
          name?: string | null
          price?: number | null
          start_date?: string | null
          transportation?: Json
          type?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      processed_documents: {
        Row: {
          content: string
          created_at: string
          created_by: string
          document_date: string | null
          id: string
          reference: string
          second_party_name: string
          second_party_signature: boolean
          second_party_title: string
          title: string
          updated_at: string
          writer_name: string
          writer_title: string
        }
        Insert: {
          content?: string
          created_at?: string
          created_by: string
          document_date?: string | null
          id?: string
          reference?: string
          second_party_name?: string
          second_party_signature?: boolean
          second_party_title?: string
          title: string
          updated_at?: string
          writer_name?: string
          writer_title?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string
          document_date?: string | null
          id?: string
          reference?: string
          second_party_name?: string
          second_party_signature?: boolean
          second_party_title?: string
          title?: string
          updated_at?: string
          writer_name?: string
          writer_title?: string
        }
        Relationships: []
      }
      payment_plans: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      payments: {
        Row: {
          account_no: string | null
          client_id: string
          created_at: string
          discount: number
          id: string
          payment_history: Json
          payment_plan: Json
          plan: string | null
          status: Json
          total: number
          updated_at: string
        }
        Insert: {
          account_no?: string | null
          client_id: string
          created_at?: string
          discount?: number
          id?: string
          payment_history?: Json
          payment_plan?: Json
          plan?: string | null
          status?: Json
          total?: number
          updated_at?: string
        }
        Update: {
          account_no?: string | null
          client_id?: string
          created_at?: string
          discount?: number
          id?: string
          payment_history?: Json
          payment_plan?: Json
          plan?: string | null
          status?: Json
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_client_id_fkey"
            columns: ["client_id"]
            referencedRelation: "clients"
            referencedColumns: ["id"]
          }
        ]
      }
      profiles: {
        Row: {
          approval_status: string
          approved_at: string | null
          approved_by: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          requested_role: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          requested_role?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          approval_status?: string
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          requested_role?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      planner_categories: PlannerTable<
        { id: string; name: string; active: boolean; created_by: string | null; created_at: string },
        { id?: string; name: string; active?: boolean; created_by?: string | null; created_at?: string },
        { id?: string; name?: string; active?: boolean; created_by?: string | null; created_at?: string }
      >
      planner_departments: PlannerTable<
        { id: string; name: string; active: boolean; created_by: string | null; created_at: string },
        { id?: string; name: string; active?: boolean; created_by?: string | null; created_at?: string },
        { id?: string; name?: string; active?: boolean; created_by?: string | null; created_at?: string }
      >
      planner_tasks: PlannerTable<
        PlannerTaskRow,
        Omit<PlannerTaskRow, "id" | "status" | "archived_at" | "created_at" | "updated_at"> & {
          id?: string; status?: string; archived_at?: string | null; created_at?: string; updated_at?: string
        },
        Partial<PlannerTaskRow>
      >
      planner_assignments: PlannerTable<
        { id: string; task_id: string; assignee_id: string; responsibility: string; primary_accountable: boolean; status: string; progress: number; submitted_at: string | null; completed_at: string | null; created_at: string; updated_at: string },
        { id?: string; task_id: string; assignee_id: string; responsibility?: string; primary_accountable?: boolean; status?: string; progress?: number; submitted_at?: string | null; completed_at?: string | null; created_at?: string; updated_at?: string },
        { id?: string; task_id?: string; assignee_id?: string; responsibility?: string; primary_accountable?: boolean; status?: string; progress?: number; submitted_at?: string | null; completed_at?: string | null; created_at?: string; updated_at?: string }
      >
      planner_comments: PlannerTable<
        { id: string; task_id: string; assignment_id: string | null; author_id: string; body: string; created_at: string },
        { id?: string; task_id: string; assignment_id?: string | null; author_id: string; body: string; created_at?: string },
        { id?: string; task_id?: string; assignment_id?: string | null; author_id?: string; body?: string; created_at?: string }
      >
      planner_submissions: PlannerTable<
        { id: string; assignment_id: string; submitted_by: string; notes: string; evidence_paths: string[]; created_at: string },
        { id?: string; assignment_id: string; submitted_by: string; notes?: string; evidence_paths?: string[]; created_at?: string },
        { id?: string; assignment_id?: string; submitted_by?: string; notes?: string; evidence_paths?: string[]; created_at?: string }
      >
      planner_verifications: PlannerTable<
        { id: string; submission_id: string; assignment_id: string; reviewer_id: string; decision: string; feedback: string; created_at: string },
        { id?: string; submission_id: string; assignment_id: string; reviewer_id: string; decision: string; feedback?: string; created_at?: string },
        { id?: string; submission_id?: string; assignment_id?: string; reviewer_id?: string; decision?: string; feedback?: string; created_at?: string }
      >
      planner_extension_requests: PlannerTable<
        { id: string; assignment_id: string; requested_by: string; requested_deadline: string; reason: string; status: string; reviewed_by: string | null; feedback: string; created_at: string; reviewed_at: string | null },
        { id?: string; assignment_id: string; requested_by: string; requested_deadline: string; reason: string; status?: string; reviewed_by?: string | null; feedback?: string; created_at?: string; reviewed_at?: string | null },
        { id?: string; assignment_id?: string; requested_by?: string; requested_deadline?: string; reason?: string; status?: string; reviewed_by?: string | null; feedback?: string; created_at?: string; reviewed_at?: string | null }
      >
      planner_events: PlannerTable<
        { id: string; title: string; description: string; event_type: string; starts_at: string; ends_at: string | null; department: string; participant_ids: string[]; recurrence: string | null; created_by: string; created_at: string; updated_at: string },
        { id?: string; title: string; description?: string; event_type?: string; starts_at: string; ends_at?: string | null; department?: string; participant_ids?: string[]; recurrence?: string | null; created_by: string; created_at?: string; updated_at?: string },
        { id?: string; title?: string; description?: string; event_type?: string; starts_at?: string; ends_at?: string | null; department?: string; participant_ids?: string[]; recurrence?: string | null; created_by?: string; created_at?: string; updated_at?: string }
      >
      planner_responsibilities: PlannerTable<
        { id: string; member_id: string; position: string; department: string; responsibilities: string; reporting_to: string | null; active: boolean; created_by: string; created_at: string; updated_at: string },
        { id?: string; member_id: string; position?: string; department?: string; responsibilities?: string; reporting_to?: string | null; active?: boolean; created_by: string; created_at?: string; updated_at?: string },
        { id?: string; member_id?: string; position?: string; department?: string; responsibilities?: string; reporting_to?: string | null; active?: boolean; created_by?: string; created_at?: string; updated_at?: string }
      >
      planner_notifications: PlannerTable<
        { id: string; user_id: string; task_id: string | null; event_id: string | null; notification_type: string; message: string; dedupe_key: string | null; read_at: string | null; created_at: string },
        { id?: string; user_id: string; task_id?: string | null; event_id?: string | null; notification_type: string; message: string; dedupe_key?: string | null; read_at?: string | null; created_at?: string },
        { id?: string; user_id?: string; task_id?: string | null; event_id?: string | null; notification_type?: string; message?: string; dedupe_key?: string | null; read_at?: string | null; created_at?: string }
      >
      planner_activity_logs: PlannerTable<
        { id: string; task_id: string | null; assignment_id: string | null; actor_id: string | null; action: string; details: Json; created_at: string },
        { id?: string; task_id?: string | null; assignment_id?: string | null; actor_id?: string | null; action: string; details?: Json; created_at?: string },
        { id?: string; task_id?: string | null; assignment_id?: string | null; actor_id?: string | null; action?: string; details?: Json; created_at?: string }
      >
      site_content: {
        Row: {
          data: Json
          key: string
          updated_at: string
        }
        Insert: {
          data?: Json
          key: string
          updated_at?: string
        }
        Update: {
          data?: Json
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      tours: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image: string | null
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      booking_details: {
        Row: {
          app_id: string | null
          booking_date: string | null
          booking_id: string | null
          booking_status: string | null
          client_id: string | null
          first_name: string | null
          national_id: string | null
          package_id: number | null
          package_name: string | null
          package_price: number | null
          package_type: string | null
          payment_method: Json | null
          second_name: string | null
          total_amount: number | null
          travelers_no: number | null
        }
        Relationships: []
      }
      client_payment_summary: {
        Row: {
          client_id: string | null
          first_name: string | null
          national_id: string | null
          net_payment: number | null
          payment_discount: number | null
          payment_plan: string | null
          payment_status: Json | null
          payment_total: number | null
          second_name: string | null
          total_booking_amount: number | null
          total_bookings: number | null
        }
        Relationships: []
      }
      contribution_summary: {
        Row: {
          contribution_date: string | null
          created_at: string | null
          first_name: string | null
          id: string | null
          second_name: string | null
          total: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      approve_user_account: {
        Args: { target_user_id: string; approved_role?: string | null }
        Returns: undefined
      }
      delete_client_and_payments: {
        Args: { p_client_id: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_admin_or_editor: { Args: { _user_id: string }; Returns: boolean }
      can_view_business_summary_data: { Args: Record<PropertyKey, never>; Returns: boolean }
      planner_create_task: { Args: { task_payload: Json; assignment_payload: Json }; Returns: string }
      planner_update_task: { Args: { target_task_id: string; task_payload: Json }; Returns: undefined }
      planner_archive_task: { Args: { target_task_id: string }; Returns: undefined }
      planner_refresh_deadline_notifications: { Args: Record<PropertyKey, never>; Returns: number }
      planner_request_extension: { Args: { target_assignment_id: string; requested_deadline: string; request_reason: string }; Returns: string }
      planner_review_extension: { Args: { target_request_id: string; review_decision: string; review_feedback?: string }; Returns: undefined }
      planner_submit_work: { Args: { target_assignment_id: string; submission_notes?: string; evidence_paths?: string[] }; Returns: string }
      planner_review_submission: { Args: { target_submission_id: string; review_decision: string; review_feedback?: string }; Returns: undefined }
      reject_user_account: {
        Args: { target_user_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "tech" | "business" | "secretary" | "media" | "developer"
      package_type: "hajj" | "umrah"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "tech", "business", "secretary", "media", "developer"],
    },
  },
} as const