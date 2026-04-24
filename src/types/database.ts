export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      admin_users: {
        Row: {
          created_at: string
          display_name: string
          email: string
          id: string
          is_active: boolean
          last_login_at: string | null
          password_hash: string
          role: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          display_name: string
          email: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          password_hash: string
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          password_hash?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      anti_social_checks: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          expires_at: string | null
          id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by_admin_id: string | null
          status: string
          stripe_checkout_session_id: string | null
          stripe_payment_intent_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          company_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by_admin_id?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by_admin_id?: string | null
          status?: string
          stripe_checkout_session_id?: string | null
          stripe_payment_intent_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "anti_social_checks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "anti_social_checks_reviewed_by_admin_id_fkey"
            columns: ["reviewed_by_admin_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          applicant_company_id: string
          assigned_user_ids: string[]
          created_at: string
          id: string
          project_id: string
          status: string
          updated_at: string
        }
        Insert: {
          applicant_company_id: string
          assigned_user_ids?: string[]
          created_at?: string
          id?: string
          project_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          applicant_company_id?: string
          assigned_user_ids?: string[]
          created_at?: string
          id?: string
          project_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_applicant_company_id_fkey"
            columns: ["applicant_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      attribution_user_links: {
        Row: {
          attribution_id: string
          created_at: string
          id: string
          link_type: string
          linked_at: string
          user_id: string
        }
        Insert: {
          attribution_id: string
          created_at?: string
          id?: string
          link_type: string
          linked_at?: string
          user_id: string
        }
        Update: {
          attribution_id?: string
          created_at?: string
          id?: string
          link_type?: string
          linked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attribution_user_links_attribution_id_fkey"
            columns: ["attribution_id"]
            isOneToOne: false
            referencedRelation: "attributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attribution_user_links_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      attributions: {
        Row: {
          attributed_at: string
          browser_name: string | null
          click_id: string | null
          created_at: string
          device_type: string | null
          id: string
          landing_page: string
          landing_path: string | null
          os_name: string | null
          referral_code: string | null
          referrer_domain: string | null
          referrer_url: string | null
          search_keyword: string | null
          session_key: string | null
          source_type: string
          touchpoint_type: string
          updated_at: string
          user_agent: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        Insert: {
          attributed_at?: string
          browser_name?: string | null
          click_id?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          landing_page: string
          landing_path?: string | null
          os_name?: string | null
          referral_code?: string | null
          referrer_domain?: string | null
          referrer_url?: string | null
          search_keyword?: string | null
          session_key?: string | null
          source_type: string
          touchpoint_type: string
          updated_at?: string
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          attributed_at?: string
          browser_name?: string | null
          click_id?: string | null
          created_at?: string
          device_type?: string | null
          id?: string
          landing_page?: string
          landing_path?: string | null
          os_name?: string | null
          referral_code?: string | null
          referrer_domain?: string | null
          referrer_url?: string | null
          search_keyword?: string | null
          session_key?: string | null
          source_type?: string
          touchpoint_type?: string
          updated_at?: string
          user_agent?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: []
      }
      badge_applications: {
        Row: {
          admin_notes: string | null
          applicant_user_id: string
          badge_type: string
          company_id: string
          created_at: string
          document_urls: string[]
          form_data: Json
          id: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewer_admin_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          admin_notes?: string | null
          applicant_user_id: string
          badge_type: string
          company_id: string
          created_at?: string
          document_urls?: string[]
          form_data?: Json
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewer_admin_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          applicant_user_id?: string
          badge_type?: string
          company_id?: string
          created_at?: string
          document_urls?: string[]
          form_data?: Json
          id?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewer_admin_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "badge_applications_applicant_user_id_fkey"
            columns: ["applicant_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "badge_applications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "badge_applications_reviewer_admin_id_fkey"
            columns: ["reviewer_admin_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_room_participants: {
        Row: {
          chat_room_id: string
          joined_at: string
          user_id: string
        }
        Insert: {
          chat_room_id: string
          joined_at?: string
          user_id: string
        }
        Update: {
          chat_room_id?: string
          joined_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_room_participants_chat_room_id_fkey"
            columns: ["chat_room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_room_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_rooms: {
        Row: {
          company_ids: string[]
          created_at: string
          id: string
          participant_user_ids: string[]
          project_id: string
        }
        Insert: {
          company_ids: string[]
          created_at?: string
          id?: string
          participant_user_ids?: string[]
          project_id: string
        }
        Update: {
          company_ids?: string[]
          created_at?: string
          id?: string
          participant_user_ids?: string[]
          project_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_rooms_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          address: string
          anti_social_check_expires_at: string | null
          anti_social_check_status: string
          average_rating: number
          business_category_large_codes: string[] | null
          business_category_small_codes: string[] | null
          capital_amount: number | null
          construction_license_number: string | null
          contact_info: string
          created_at: string
          employee_count: number | null
          facebook_url: string | null
          founded_year: number | null
          id: string
          identity_verification_status: string
          instagram_url: string | null
          invoice_registration_number: string | null
          last_invoice_seq: number
          logo_url: string | null
          name: string
          photo_urls: string[] | null
          receiving_interest: string
          receiving_interest_set_at: string
          referral_badge: string | null
          referral_code: string
          referral_count: number
          rejection_reason: string | null
          service_area_prefectures: string[] | null
          specialties: string | null
          status: string
          strengths: string | null
          stripe_identity_session_id: string | null
          updated_at: string
          website_url: string | null
          x_url: string | null
        }
        Insert: {
          address: string
          anti_social_check_expires_at?: string | null
          anti_social_check_status?: string
          average_rating?: number
          business_category_large_codes?: string[] | null
          business_category_small_codes?: string[] | null
          capital_amount?: number | null
          construction_license_number?: string | null
          contact_info: string
          created_at?: string
          employee_count?: number | null
          facebook_url?: string | null
          founded_year?: number | null
          id?: string
          identity_verification_status?: string
          instagram_url?: string | null
          invoice_registration_number?: string | null
          last_invoice_seq?: number
          logo_url?: string | null
          name: string
          photo_urls?: string[] | null
          receiving_interest?: string
          receiving_interest_set_at?: string
          referral_badge?: string | null
          referral_code: string
          referral_count?: number
          rejection_reason?: string | null
          service_area_prefectures?: string[] | null
          specialties?: string | null
          status?: string
          strengths?: string | null
          stripe_identity_session_id?: string | null
          updated_at?: string
          website_url?: string | null
          x_url?: string | null
        }
        Update: {
          address?: string
          anti_social_check_expires_at?: string | null
          anti_social_check_status?: string
          average_rating?: number
          business_category_large_codes?: string[] | null
          business_category_small_codes?: string[] | null
          capital_amount?: number | null
          construction_license_number?: string | null
          contact_info?: string
          created_at?: string
          employee_count?: number | null
          facebook_url?: string | null
          founded_year?: number | null
          id?: string
          identity_verification_status?: string
          instagram_url?: string | null
          invoice_registration_number?: string | null
          last_invoice_seq?: number
          logo_url?: string | null
          name?: string
          photo_urls?: string[] | null
          receiving_interest?: string
          receiving_interest_set_at?: string
          referral_badge?: string | null
          referral_code?: string
          referral_count?: number
          rejection_reason?: string | null
          service_area_prefectures?: string[] | null
          specialties?: string | null
          status?: string
          strengths?: string | null
          stripe_identity_session_id?: string | null
          updated_at?: string
          website_url?: string | null
          x_url?: string | null
        }
        Relationships: []
      }
      company_badges: {
        Row: {
          badge_type: string
          company_id: string
          created_at: string
          expires_at: string | null
          id: string
          metadata: Json
          status: string
          updated_at: string
          verified_at: string | null
        }
        Insert: {
          badge_type: string
          company_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          metadata?: Json
          status?: string
          updated_at?: string
          verified_at?: string | null
        }
        Update: {
          badge_type?: string
          company_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          metadata?: Json
          status?: string
          updated_at?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "company_badges_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      construction_records: {
        Row: {
          content: string
          count: number
          created_at: string
          id: string
          updated_at: string
          user_id: string
          years_of_experience: number
        }
        Insert: {
          content: string
          count: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
          years_of_experience: number
        }
        Update: {
          content?: string
          count?: number
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
          years_of_experience?: number
        }
        Relationships: [
          {
            foreignKeyName: "construction_records_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_items: {
        Row: {
          amount: number
          created_at: string
          description: string
          id: string
          invoice_id: string
          quantity: number
          sort_order: number
          tax_rate: number
          unit: string | null
          unit_price: number
        }
        Insert: {
          amount: number
          created_at?: string
          description: string
          id?: string
          invoice_id: string
          quantity?: number
          sort_order?: number
          tax_rate?: number
          unit?: string | null
          unit_price: number
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          id?: string
          invoice_id?: string
          quantity?: number
          sort_order?: number
          tax_rate?: number
          unit?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_items_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          client_address: string | null
          client_address_snapshot: string | null
          client_company_id: string | null
          client_name: string
          client_name_snapshot: string | null
          company_id: string
          created_at: string
          created_by_user_id: string
          due_date: string | null
          id: string
          invoice_number: string
          issue_date: string
          issued_at: string | null
          issuer_address: string | null
          issuer_name: string | null
          issuer_registration_number: string | null
          notes: string | null
          order_id: string | null
          payment_confirmed_at: string | null
          pdf_url: string | null
          project_id: string | null
          status: string
          subtotal_amount: number
          tax_amount_10: number
          tax_amount_8: number
          total_amount: number
          updated_at: string
        }
        Insert: {
          client_address?: string | null
          client_address_snapshot?: string | null
          client_company_id?: string | null
          client_name: string
          client_name_snapshot?: string | null
          company_id: string
          created_at?: string
          created_by_user_id: string
          due_date?: string | null
          id?: string
          invoice_number: string
          issue_date: string
          issued_at?: string | null
          issuer_address?: string | null
          issuer_name?: string | null
          issuer_registration_number?: string | null
          notes?: string | null
          order_id?: string | null
          payment_confirmed_at?: string | null
          pdf_url?: string | null
          project_id?: string | null
          status?: string
          subtotal_amount?: number
          tax_amount_10?: number
          tax_amount_8?: number
          total_amount?: number
          updated_at?: string
        }
        Update: {
          client_address?: string | null
          client_address_snapshot?: string | null
          client_company_id?: string | null
          client_name?: string
          client_name_snapshot?: string | null
          company_id?: string
          created_at?: string
          created_by_user_id?: string
          due_date?: string | null
          id?: string
          invoice_number?: string
          issue_date?: string
          issued_at?: string | null
          issuer_address?: string | null
          issuer_name?: string | null
          issuer_registration_number?: string | null
          notes?: string | null
          order_id?: string | null
          payment_confirmed_at?: string | null
          pdf_url?: string | null
          project_id?: string | null
          status?: string
          subtotal_amount?: number
          tax_amount_10?: number
          tax_amount_8?: number
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_client_company_id_fkey"
            columns: ["client_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      job_postings: {
        Row: {
          benefits: string
          business_contents: string | null
          city: string
          company_id: string
          contract_period: string
          created_at: string
          description: string
          education: string | null
          expires_at: string | null
          headcount: number | null
          holiday: string
          id: string
          image_urls: string[] | null
          insurance: string
          is_featured: boolean
          job_information: string | null
          job_type: string
          prevent_smoke: string
          published_at: string | null
          reference_number: string
          rejection_reason: string | null
          recommended_points: string[]
          requirements: string | null
          salary: string
          salary_max_amount: number | null
          salary_min_amount: number | null
          salary_type: string | null
          state: string
          station: string | null
          status: string
          title: string
          trial_period: string | null
          updated_at: string
          working_hours: string
        }
        Insert: {
          benefits: string
          business_contents?: string | null
          city: string
          company_id: string
          contract_period: string
          created_at?: string
          description: string
          education?: string | null
          expires_at?: string | null
          headcount?: number | null
          holiday: string
          id?: string
          image_urls?: string[] | null
          insurance: string
          is_featured?: boolean
          job_information?: string | null
          job_type: string
          prevent_smoke: string
          published_at?: string | null
          reference_number: string
          rejection_reason?: string | null
          recommended_points?: string[]
          requirements?: string | null
          salary: string
          salary_max_amount?: number | null
          salary_min_amount?: number | null
          salary_type?: string | null
          state: string
          station?: string | null
          status?: string
          title: string
          trial_period?: string | null
          updated_at?: string
          working_hours: string
        }
        Update: {
          benefits?: string
          business_contents?: string | null
          city?: string
          company_id?: string
          contract_period?: string
          created_at?: string
          description?: string
          education?: string | null
          expires_at?: string | null
          headcount?: number | null
          holiday?: string
          id?: string
          image_urls?: string[] | null
          insurance?: string
          is_featured?: boolean
          job_information?: string | null
          job_type?: string
          prevent_smoke?: string
          published_at?: string | null
          reference_number?: string
          rejection_reason?: string | null
          recommended_points?: string[]
          requirements?: string | null
          salary?: string
          salary_max_amount?: number | null
          salary_min_amount?: number | null
          salary_type?: string | null
          state?: string
          station?: string | null
          status?: string
          title?: string
          trial_period?: string | null
          updated_at?: string
          working_hours?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_postings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          attachment_urls: string[] | null
          chat_room_id: string
          content: string
          created_at: string
          id: string
          message_kind: string
          read_by_user_ids: string[] | null
          sender_user_id: string
        }
        Insert: {
          attachment_urls?: string[] | null
          chat_room_id: string
          content: string
          created_at?: string
          id?: string
          message_kind?: string
          read_by_user_ids?: string[] | null
          sender_user_id: string
        }
        Update: {
          attachment_urls?: string[] | null
          chat_room_id?: string
          content?: string
          created_at?: string
          id?: string
          message_kind?: string
          read_by_user_ids?: string[] | null
          sender_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_chat_room_id_fkey"
            columns: ["chat_room_id"]
            isOneToOne: false
            referencedRelation: "chat_rooms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_user_id_fkey"
            columns: ["sender_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          created_at: string
          id: string
          is_read: boolean
          reference_id: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_read?: boolean
          reference_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_read?: boolean
          reference_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_records: {
        Row: {
          amount: number
          created_at: string
          id: string
          invoice_id: string
          notes: string | null
          payment_date: string
          payment_method: string
          recorded_by_user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          invoice_id: string
          notes?: string | null
          payment_date: string
          payment_method?: string
          recorded_by_user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          invoice_id?: string
          notes?: string | null
          payment_date?: string
          payment_method?: string
          recorded_by_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_records_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_records_recorded_by_user_id_fkey"
            columns: ["recorded_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          company_id: string
          compensation: string
          created_at: string
          created_by_user_id: string
          description: string
          end_date: string
          id: string
          location: string
          attachments: Json
          rejection_reason: string | null
          required_experience_years: number | null
          required_headcount: number
          required_job_categories: string[] | null
          required_qualifications: string[] | null
          start_date: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          company_id: string
          compensation: string
          created_at?: string
          created_by_user_id: string
          description: string
          end_date: string
          id?: string
          location: string
          attachments?: Json
          rejection_reason?: string | null
          required_experience_years?: number | null
          required_headcount?: number
          required_job_categories?: string[] | null
          required_qualifications?: string[] | null
          start_date: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          compensation?: string
          created_at?: string
          created_by_user_id?: string
          description?: string
          end_date?: string
          id?: string
          location?: string
          attachments?: Json
          rejection_reason?: string | null
          required_experience_years?: number | null
          required_headcount?: number
          required_job_categories?: string[] | null
          required_qualifications?: string[] | null
          start_date?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "projects_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_items: {
        Row: {
          amount: number
          created_at: string
          description: string
          id: string
          purchase_order_id: string
          quantity: number
          sort_order: number
          tax_rate: number
          unit: string
          unit_price: number
          updated_at: string
        }
        Insert: {
          amount?: number
          created_at?: string
          description: string
          id?: string
          purchase_order_id: string
          quantity?: number
          sort_order?: number
          tax_rate?: number
          unit?: string
          unit_price?: number
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          description?: string
          id?: string
          purchase_order_id?: string
          quantity?: number
          sort_order?: number
          tax_rate?: number
          unit?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          application_id: string
          approved_at: string | null
          approved_by_user_id: string | null
          created_at: string
          created_by_user_id: string
          delivery_conditions: string | null
          description: string | null
          id: string
          order_number: string
          ordering_company_id: string
          payment_information: string | null
          payment_terms: string | null
          pdf_url: string | null
          project_id: string
          receiving_company_id: string
          rejection_reason: string | null
          sent_at: string | null
          special_conditions: string | null
          status: string
          subtotal_amount: number
          tax_amount: number
          title: string
          total_amount: number
          updated_at: string
          work_location: string | null
          work_period_end: string | null
          work_period_start: string | null
        }
        Insert: {
          application_id: string
          approved_at?: string | null
          approved_by_user_id?: string | null
          created_at?: string
          created_by_user_id: string
          delivery_conditions?: string | null
          description?: string | null
          id?: string
          order_number: string
          ordering_company_id: string
          payment_information?: string | null
          payment_terms?: string | null
          pdf_url?: string | null
          project_id: string
          receiving_company_id: string
          rejection_reason?: string | null
          sent_at?: string | null
          special_conditions?: string | null
          status?: string
          subtotal_amount?: number
          tax_amount?: number
          title: string
          total_amount?: number
          updated_at?: string
          work_location?: string | null
          work_period_end?: string | null
          work_period_start?: string | null
        }
        Update: {
          application_id?: string
          approved_at?: string | null
          approved_by_user_id?: string | null
          created_at?: string
          created_by_user_id?: string
          delivery_conditions?: string | null
          description?: string | null
          id?: string
          order_number?: string
          ordering_company_id?: string
          payment_information?: string | null
          payment_terms?: string | null
          pdf_url?: string | null
          project_id?: string
          receiving_company_id?: string
          rejection_reason?: string | null
          sent_at?: string | null
          special_conditions?: string | null
          status?: string
          subtotal_amount?: number
          tax_amount?: number
          title?: string
          total_amount?: number
          updated_at?: string
          work_location?: string | null
          work_period_end?: string | null
          work_period_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_approved_by_user_id_fkey"
            columns: ["approved_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_created_by_user_id_fkey"
            columns: ["created_by_user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_ordering_company_id_fkey"
            columns: ["ordering_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_receiving_company_id_fkey"
            columns: ["receiving_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      referrals: {
        Row: {
          created_at: string
          id: string
          referred_company_id: string
          referrer_company_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          referred_company_id: string
          referrer_company_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referred_company_id?: string
          referrer_company_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referrals_referred_company_id_fkey"
            columns: ["referred_company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "referrals_referrer_company_id_fkey"
            columns: ["referrer_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          comment: string | null
          created_at: string
          id: string
          project_id: string
          rating: number
          reviewer_company_id: string
          target_company_id: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          id?: string
          project_id: string
          rating: number
          reviewer_company_id: string
          target_company_id: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          id?: string
          project_id?: string
          rating?: number
          reviewer_company_id?: string
          target_company_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_reviewer_company_id_fkey"
            columns: ["reviewer_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_target_company_id_fkey"
            columns: ["target_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      sms_verification_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          phone_number: string
          verified: boolean
        }
        Insert: {
          code: string
          created_at?: string
          expires_at: string
          id?: string
          phone_number: string
          verified?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          phone_number?: string
          verified?: boolean
        }
        Relationships: []
      }
      user_auth_providers: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          email_verified: boolean
          id: string
          last_used_at: string
          metadata: Json
          provider: string
          provider_user_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          email_verified?: boolean
          id?: string
          last_used_at?: string
          metadata?: Json
          provider: string
          provider_user_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          email_verified?: boolean
          id?: string
          last_used_at?: string
          metadata?: Json
          provider?: string
          provider_user_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_auth_providers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      user_availability: {
        Row: {
          available_date: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          available_date: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          available_date?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_availability_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      users: {
        Row: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          display_name: string
          email: string | null
          id: string
          job_category: string | null
          line_notification_enabled: boolean
          line_user_id: string | null
          phone_number: string | null
          phone_verified: boolean
          phone_verified_at: string | null
          qualifications: string[] | null
          role: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          id?: string
          job_category?: string | null
          line_notification_enabled?: boolean
          line_user_id?: string | null
          phone_number?: string | null
          phone_verified?: boolean
          phone_verified_at?: string | null
          qualifications?: string[] | null
          role?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          company_id?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          id?: string
          job_category?: string | null
          line_notification_enabled?: boolean
          line_user_id?: string | null
          phone_number?: string | null
          phone_verified?: boolean
          phone_verified_at?: string | null
          qualifications?: string[] | null
          role?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_chat_room_participant: {
        Args: { p_chat_room_id: string; p_user_id: string }
        Returns: string[]
      }
      append_company_photo: {
        Args: {
          p_company_id: string
          p_max_photos?: number
          p_photo_url: string
        }
        Returns: string[]
      }
      append_job_posting_image: {
        Args: { p_id: string; p_max_images?: number; p_url: string }
        Returns: string[]
      }
      approve_application: {
        Args: { p_application_id: string; p_approver_company_id: string }
        Returns: Json
      }
      change_member_role: {
        Args: {
          p_company_id: string
          p_new_role: string
          p_requesting_user_id: string
          p_target_user_id: string
        }
        Returns: undefined
      }
      count_unread_messages: {
        Args: {
          p_joined_ats: string[]
          p_room_ids: string[]
          p_user_id: string
        }
        Returns: number
      }
      create_company_and_assign_admin: {
        Args: {
          p_address: string
          p_construction_license_number?: string
          p_contact_info: string
          p_name: string
          p_referral_code: string
          p_specialties?: string
          p_strengths?: string
          p_user_id: string
        }
        Returns: {
          address: string
          anti_social_check_expires_at: string | null
          anti_social_check_status: string
          average_rating: number
          construction_license_number: string | null
          contact_info: string
          created_at: string
          id: string
          identity_verification_status: string
          invoice_registration_number: string | null
          last_invoice_seq: number
          logo_url: string | null
          name: string
          photo_urls: string[] | null
          receiving_interest: string
          receiving_interest_set_at: string
          referral_badge: string | null
          referral_code: string
          referral_count: number
          rejection_reason: string | null
          specialties: string | null
          status: string
          strengths: string | null
          stripe_identity_session_id: string | null
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "companies"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      generate_invoice_number: {
        Args: { p_company_id: string }
        Returns: string
      }
      generate_order_number: { Args: never; Returns: string }
      generate_prefixed_id: { Args: { prefix: string }; Returns: string }
      increment_referral_count: {
        Args: { p_company_id: string }
        Returns: {
          referral_badge: string
          referral_count: number
        }[]
      }
      join_company_by_invite_code: {
        Args: { p_invite_code: string; p_user_id: string }
        Returns: {
          company_id: string
          company_name: string
        }[]
      }
      mark_messages_as_read: {
        Args: {
          p_before_timestamp: string
          p_chat_room_id: string
          p_user_id: string
        }
        Returns: number
      }
      remove_chat_room_participant: {
        Args: { p_chat_room_id: string; p_user_id: string }
        Returns: string[]
      }
      remove_company_member: {
        Args: {
          p_company_id: string
          p_requesting_user_id: string
          p_target_user_id: string
        }
        Returns: undefined
      }
      remove_company_photo: {
        Args: { p_company_id: string; p_photo_url: string }
        Returns: string[]
      }
      remove_job_posting_image: {
        Args: { p_id: string; p_url: string }
        Returns: string[]
      }
      replace_invoice_draft: {
        Args: {
          p_client_address: string
          p_client_company_id: string
          p_client_name: string
          p_due_date: string
          p_invoice_id: string
          p_issue_date: string
          p_items: Json
          p_notes: string
          p_order_id: string
          p_project_id: string
          p_subtotal_amount: number
          p_tax_amount_10: number
          p_tax_amount_8: number
          p_total_amount: number
          p_updated_at: string
        }
        Returns: Json
      }
      replace_purchase_order_draft: {
        Args: {
          p_delivery_conditions: string
          p_description: string
          p_items: Json
          p_payment_information: string
          p_payment_terms: string
          p_purchase_order_id: string
          p_special_conditions: string
          p_subtotal_amount: number
          p_tax_amount: number
          p_title: string
          p_total_amount: number
          p_updated_at: string
          p_work_location: string
          p_work_period_end: string
          p_work_period_start: string
        }
        Returns: Json
      }
      requesting_user_company_id: { Args: never; Returns: string }
      requesting_user_id: { Args: never; Returns: string }
      search_companies_and_users:
        | {
            Args: {
              p_anti_social_checked?: boolean
              p_available_from?: string
              p_available_to?: string
              p_badge_types?: string[]
              p_construction_content?: string
              p_construction_count_min?: number
              p_construction_experience_min?: number
              p_has_any_badge?: boolean
              p_has_referral_badge?: boolean
              p_identity_verified?: boolean
              p_job_category?: string
              p_limit?: number
              p_location?: string
              p_offset?: number
              p_qualifications?: string[]
              p_receiving_interest?: string
              p_sort?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_anti_social_checked?: boolean
              p_available_from?: string
              p_available_to?: string
              p_construction_content?: string
              p_construction_count_min?: number
              p_construction_experience_min?: number
              p_has_referral_badge?: boolean
              p_identity_verified?: boolean
              p_job_category?: string
              p_limit?: number
              p_location?: string
              p_offset?: number
              p_qualifications?: string[]
              p_receiving_interest?: string
              p_sort?: string
            }
            Returns: Json
          }
      upsert_auth_provider_user: {
        Args: {
          p_avatar_url?: string
          p_display_name?: string
          p_email?: string
          p_email_verified?: boolean
          p_metadata?: Json
          p_provider: string
          p_provider_user_id: string
        }
        Returns: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          display_name: string
          email: string | null
          id: string
          job_category: string | null
          line_notification_enabled: boolean
          line_user_id: string | null
          phone_number: string | null
          phone_verified: boolean
          phone_verified_at: string | null
          qualifications: string[] | null
          role: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "users"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      upsert_line_user: {
        Args: {
          p_avatar_url?: string
          p_display_name: string
          p_line_user_id: string
        }
        Returns: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          display_name: string
          email: string | null
          id: string
          job_category: string | null
          line_notification_enabled: boolean
          line_user_id: string | null
          phone_number: string | null
          phone_verified: boolean
          phone_verified_at: string | null
          qualifications: string[] | null
          role: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "users"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      upsert_social_user: {
        Args: {
          p_avatar_url?: string
          p_display_name?: string
          p_email?: string
          p_provider: string
          p_provider_user_id: string
        }
        Returns: {
          avatar_url: string | null
          company_id: string | null
          created_at: string
          display_name: string
          email: string | null
          id: string
          job_category: string | null
          line_notification_enabled: boolean
          line_user_id: string | null
          phone_number: string | null
          phone_verified: boolean
          phone_verified_at: string | null
          qualifications: string[] | null
          role: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "users"
          isOneToOne: false
          isSetofReturn: true
        }
      }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
