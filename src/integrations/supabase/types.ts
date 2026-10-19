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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          company_id: string
          created_at: string
          details: Json | null
          id: string
          prev_hash: string | null
          record_id: string | null
          row_hash: string | null
          table_name: string
          user_id: string | null
        }
        Insert: {
          action?: string
          company_id: string
          created_at?: string
          details?: Json | null
          id?: string
          prev_hash?: string | null
          record_id?: string | null
          row_hash?: string | null
          table_name: string
          user_id?: string | null
        }
        Update: {
          action?: string
          company_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          prev_hash?: string | null
          record_id?: string | null
          row_hash?: string | null
          table_name?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      client_portal_access: {
        Row: {
          client_id: string
          company_id: string
          created_at: string
          created_by: string | null
          email: string
          expires_at: string
          id: string
          last_login_at: string | null
          revoked: boolean
          token: string
          updated_at: string
        }
        Insert: {
          client_id: string
          company_id: string
          created_at?: string
          created_by?: string | null
          email: string
          expires_at: string
          id?: string
          last_login_at?: string | null
          revoked?: boolean
          token: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          email?: string
          expires_at?: string
          id?: string
          last_login_at?: string | null
          revoked?: boolean
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_portal_access_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_portal_access_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          category: string
          city: string
          company_id: string
          created_at: string
          email: string
          id: string
          is_active: boolean
          latitude: number | null
          longitude: number | null
          phone: string
          postal_code: string
          raison_sociale: string
          score_rentabilite: number
          siret: string
          updated_at: string
        }
        Insert: {
          address?: string | null
          category?: string
          city?: string
          company_id: string
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          phone?: string
          postal_code?: string
          raison_sociale: string
          score_rentabilite?: number
          siret?: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          category?: string
          city?: string
          company_id?: string
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          latitude?: number | null
          longitude?: number | null
          phone?: string
          postal_code?: string
          raison_sociale?: string
          score_rentabilite?: number
          siret?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      companies: {
        Row: {
          billing_period: Database["public"]["Enums"]["billing_period"]
          cancel_at_period_end: boolean
          client_count: number
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          grace_period_ends_at: string | null
          id: string
          licence_expires_at: string | null
          monthly_revenue: number
          name: string
          plan: string
          plan_id: string | null
          status: string
          subscription_end: string | null
          subscription_start: string | null
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          updated_at: string
          user_count: number
        }
        Insert: {
          billing_period?: Database["public"]["Enums"]["billing_period"]
          cancel_at_period_end?: boolean
          client_count?: number
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          grace_period_ends_at?: string | null
          id?: string
          licence_expires_at?: string | null
          monthly_revenue?: number
          name: string
          plan?: string
          plan_id?: string | null
          status?: string
          subscription_end?: string | null
          subscription_start?: string | null
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          user_count?: number
        }
        Update: {
          billing_period?: Database["public"]["Enums"]["billing_period"]
          cancel_at_period_end?: boolean
          client_count?: number
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          grace_period_ends_at?: string | null
          id?: string
          licence_expires_at?: string | null
          monthly_revenue?: number
          name?: string
          plan?: string
          plan_id?: string | null
          status?: string
          subscription_end?: string | null
          subscription_start?: string | null
          subscription_status?: Database["public"]["Enums"]["subscription_status"]
          updated_at?: string
          user_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "companies_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          amount_ht: number
          auto_generate: boolean
          auto_renew: boolean
          client_id: string
          company_id: string
          created_at: string
          default_assigned_to: string | null
          description: string
          end_date: string | null
          frequency: string
          id: string
          intervention_type: string
          last_generated_at: string | null
          next_due_date: string
          renewal_notice_days: number
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          amount_ht?: number
          auto_generate?: boolean
          auto_renew?: boolean
          client_id: string
          company_id: string
          created_at?: string
          default_assigned_to?: string | null
          description?: string
          end_date?: string | null
          frequency?: string
          id?: string
          intervention_type?: string
          last_generated_at?: string | null
          next_due_date?: string
          renewal_notice_days?: number
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          amount_ht?: number
          auto_generate?: boolean
          auto_renew?: boolean
          client_id?: string
          company_id?: string
          created_at?: string
          default_assigned_to?: string | null
          description?: string
          end_date?: string | null
          frequency?: string
          id?: string
          intervention_type?: string
          last_generated_at?: string | null
          next_due_date?: string
          renewal_notice_days?: number
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contracts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      cron_run_logs: {
        Row: {
          created_at: string
          duration_ms: number | null
          error_message: string | null
          finished_at: string | null
          http_status: number | null
          id: string
          job_name: string
          payload: Json | null
          started_at: string
          status: string
        }
        Insert: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          job_name: string
          payload?: Json | null
          started_at?: string
          status: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          finished_at?: string | null
          http_status?: number | null
          id?: string
          job_name?: string
          payload?: Json | null
          started_at?: string
          status?: string
        }
        Relationships: []
      }
      documents: {
        Row: {
          chain_hash: string | null
          client_id: string
          company_id: string
          content_hash: string | null
          created_at: string
          deleted_at: string | null
          discount_amount: number
          id: string
          intervention_id: string | null
          issue_date: string
          issued_at: string | null
          notes: string | null
          number: string | null
          original_document_id: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          pdf_hash: string | null
          revision_comment: string | null
          status: Database["public"]["Enums"]["document_status"]
          subtotal: number
          tax_amount: number
          tax_rate: number
          total: number
          type: Database["public"]["Enums"]["document_type"]
          updated_at: string
          validated_at: string | null
          validation_token: string | null
          validation_token_expires_at: string | null
          version: number
        }
        Insert: {
          chain_hash?: string | null
          client_id: string
          company_id: string
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          discount_amount?: number
          id?: string
          intervention_id?: string | null
          issue_date?: string
          issued_at?: string | null
          notes?: string | null
          number?: string | null
          original_document_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pdf_hash?: string | null
          revision_comment?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
          type?: Database["public"]["Enums"]["document_type"]
          updated_at?: string
          validated_at?: string | null
          validation_token?: string | null
          validation_token_expires_at?: string | null
          version?: number
        }
        Update: {
          chain_hash?: string | null
          client_id?: string
          company_id?: string
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          discount_amount?: number
          id?: string
          intervention_id?: string | null
          issue_date?: string
          issued_at?: string | null
          notes?: string | null
          number?: string | null
          original_document_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          pdf_hash?: string | null
          revision_comment?: string | null
          status?: Database["public"]["Enums"]["document_status"]
          subtotal?: number
          tax_amount?: number
          tax_rate?: number
          total?: number
          type?: Database["public"]["Enums"]["document_type"]
          updated_at?: string
          validated_at?: string | null
          validation_token?: string | null
          validation_token_expires_at?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_original_document_id_fkey"
            columns: ["original_document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      expense_categories: {
        Row: {
          color: string | null
          company_id: string
          created_at: string
          icon: string | null
          id: string
          is_active: boolean
          name: string
          updated_at: string
        }
        Insert: {
          color?: string | null
          company_id: string
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          company_id?: string
          created_at?: string
          icon?: string | null
          id?: string
          is_active?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expense_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount_ht: number
          amount_ttc: number
          category_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          expense_date: string
          id: string
          intervention_id: string | null
          number: string | null
          ocr_raw: Json | null
          paid_date: string | null
          parent_expense_id: string | null
          payment_method: string | null
          receipt_url: string | null
          recurrence: Database["public"]["Enums"]["expense_recurrence"]
          recurrence_next_date: string | null
          status: Database["public"]["Enums"]["expense_status"]
          supplier_id: string | null
          tax_amount: number
          tax_rate: number
          title: string
          treasury_account_id: string | null
          updated_at: string
        }
        Insert: {
          amount_ht?: number
          amount_ttc?: number
          category_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          expense_date?: string
          id?: string
          intervention_id?: string | null
          number?: string | null
          ocr_raw?: Json | null
          paid_date?: string | null
          parent_expense_id?: string | null
          payment_method?: string | null
          receipt_url?: string | null
          recurrence?: Database["public"]["Enums"]["expense_recurrence"]
          recurrence_next_date?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          supplier_id?: string | null
          tax_amount?: number
          tax_rate?: number
          title: string
          treasury_account_id?: string | null
          updated_at?: string
        }
        Update: {
          amount_ht?: number
          amount_ttc?: number
          category_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          expense_date?: string
          id?: string
          intervention_id?: string | null
          number?: string | null
          ocr_raw?: Json | null
          paid_date?: string | null
          parent_expense_id?: string | null
          payment_method?: string | null
          receipt_url?: string | null
          recurrence?: Database["public"]["Enums"]["expense_recurrence"]
          recurrence_next_date?: string | null
          status?: Database["public"]["Enums"]["expense_status"]
          supplier_id?: string | null
          tax_amount?: number
          tax_rate?: number
          title?: string
          treasury_account_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "expense_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_parent_expense_id_fkey"
            columns: ["parent_expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_treasury_account_id_fkey"
            columns: ["treasury_account_id"]
            isOneToOne: false
            referencedRelation: "treasury_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      intervention_ratings: {
        Row: {
          client_id: string
          comment: string
          company_id: string
          created_at: string
          id: string
          intervention_id: string
          rating: number | null
          submitted_at: string | null
          token: string
          updated_at: string
        }
        Insert: {
          client_id: string
          comment?: string
          company_id: string
          created_at?: string
          id?: string
          intervention_id: string
          rating?: number | null
          submitted_at?: string | null
          token?: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          comment?: string
          company_id?: string
          created_at?: string
          id?: string
          intervention_id?: string
          rating?: number | null
          submitted_at?: string | null
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "intervention_ratings_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_ratings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intervention_ratings_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: true
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
        ]
      }
      interventions: {
        Row: {
          assigned_to: string | null
          client_id: string
          company_id: string
          completed_at: string | null
          created_at: string
          description: string
          id: string
          priority: Database["public"]["Enums"]["intervention_priority"]
          rapport_json: Json | null
          scheduled_at: string | null
          service_type: Database["public"]["Enums"]["service_type"]
          status: Database["public"]["Enums"]["intervention_status"]
          title: string
          type: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          client_id: string
          company_id: string
          completed_at?: string | null
          created_at?: string
          description?: string
          id?: string
          priority?: Database["public"]["Enums"]["intervention_priority"]
          rapport_json?: Json | null
          scheduled_at?: string | null
          service_type?: Database["public"]["Enums"]["service_type"]
          status?: Database["public"]["Enums"]["intervention_status"]
          title: string
          type?: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          client_id?: string
          company_id?: string
          completed_at?: string | null
          created_at?: string
          description?: string
          id?: string
          priority?: Database["public"]["Enums"]["intervention_priority"]
          rapport_json?: Json | null
          scheduled_at?: string | null
          service_type?: Database["public"]["Enums"]["service_type"]
          status?: Database["public"]["Enums"]["intervention_status"]
          title?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "interventions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "interventions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_sequences: {
        Row: {
          company_id: string
          doc_type: Database["public"]["Enums"]["document_type"]
          last_number: number
          year: number
        }
        Insert: {
          company_id: string
          doc_type: Database["public"]["Enums"]["document_type"]
          last_number?: number
          year: number
        }
        Update: {
          company_id?: string
          doc_type?: Database["public"]["Enums"]["document_type"]
          last_number?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_sequences_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      line_items: {
        Row: {
          created_at: string
          description: string
          document_id: string
          id: string
          quantity: number
          unit: string
          unit_price: number
        }
        Insert: {
          created_at?: string
          description?: string
          document_id: string
          id?: string
          quantity?: number
          unit?: string
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          document_id?: string
          id?: string
          quantity?: number
          unit?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "line_items_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          company_id: string
          created_at: string
          id: string
          invited_by: string | null
          is_active: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          invited_by?: string | null
          is_active?: boolean
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          invited_by?: string | null
          is_active?: boolean
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          company_id: string
          created_at: string
          id: string
          is_read: boolean
          push_sent_at: string | null
          title: string
          type: string
          user_id: string | null
        }
        Insert: {
          body?: string
          company_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          push_sent_at?: string | null
          title: string
          type?: string
          user_id?: string | null
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          push_sent_at?: string | null
          title?: string
          type?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_transactions: {
        Row: {
          amount: number
          billing_period: Database["public"]["Enums"]["billing_period"]
          company_id: string
          created_at: string
          currency: string
          event_type: string
          failure_reason: string | null
          id: string
          paid_at: string | null
          period_end: string | null
          period_start: string | null
          plan_id: string | null
          provider: string
          provider_subscription_id: string | null
          provider_transaction_id: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          billing_period?: Database["public"]["Enums"]["billing_period"]
          company_id: string
          created_at?: string
          currency?: string
          event_type?: string
          failure_reason?: string | null
          id?: string
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          plan_id?: string | null
          provider?: string
          provider_subscription_id?: string | null
          provider_transaction_id?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          billing_period?: Database["public"]["Enums"]["billing_period"]
          company_id?: string
          created_at?: string
          currency?: string
          event_type?: string
          failure_reason?: string | null
          id?: string
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          plan_id?: string | null
          provider?: string
          provider_subscription_id?: string | null
          provider_transaction_id?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_transactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_transactions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_change_logs: {
        Row: {
          actor_email: string | null
          actor_id: string | null
          change_type: string
          company_id: string
          created_at: string
          id: string
          new_plan_id: string | null
          new_plan_name: string | null
          previous_plan_id: string | null
          previous_plan_name: string | null
        }
        Insert: {
          actor_email?: string | null
          actor_id?: string | null
          change_type: string
          company_id: string
          created_at?: string
          id?: string
          new_plan_id?: string | null
          new_plan_name?: string | null
          previous_plan_id?: string | null
          previous_plan_name?: string | null
        }
        Update: {
          actor_email?: string | null
          actor_id?: string | null
          change_type?: string
          company_id?: string
          created_at?: string
          id?: string
          new_plan_id?: string | null
          new_plan_name?: string | null
          previous_plan_id?: string | null
          previous_plan_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_change_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_change_logs_new_plan_id_fkey"
            columns: ["new_plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_change_logs_previous_plan_id_fkey"
            columns: ["previous_plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_messages: {
        Row: {
          attachment_url: string | null
          body: string
          client_id: string
          company_id: string
          created_at: string
          created_by: string | null
          id: string
          read_at: string | null
          sender: string
          subject: string | null
        }
        Insert: {
          attachment_url?: string | null
          body: string
          client_id: string
          company_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          read_at?: string | null
          sender: string
          subject?: string | null
        }
        Update: {
          attachment_url?: string | null
          body?: string
          client_id?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          read_at?: string | null
          sender?: string
          subject?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "portal_messages_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_messages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      portal_requests: {
        Row: {
          client_id: string
          company_id: string
          converted_intervention_id: string | null
          created_at: string
          description: string | null
          id: string
          priority: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          client_id: string
          company_id: string
          converted_intervention_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          client_id?: string
          company_id?: string
          converted_intervention_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          priority?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_requests_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_requests_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_requests_converted_intervention_id_fkey"
            columns: ["converted_intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          company_id: string | null
          created_at: string
          current_company_id: string | null
          email: string
          first_name: string
          id: string
          is_active: boolean
          last_login_at: string | null
          last_name: string
          two_fa_enabled: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          current_company_id?: string | null
          email: string
          first_name?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          last_name?: string
          two_fa_enabled?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          current_company_id?: string | null
          email?: string
          first_name?: string
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          last_name?: string
          two_fa_enabled?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_current_company_id_fkey"
            columns: ["current_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_order_items: {
        Row: {
          created_at: string
          description: string
          id: string
          purchase_order_id: string
          quantity: number
          stock_item_id: string | null
          total: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          purchase_order_id: string
          quantity?: number
          stock_item_id?: string | null
          total?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          purchase_order_id?: string
          quantity?: number
          stock_item_id?: string | null
          total?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          expected_date: string | null
          expense_id: string | null
          id: string
          notes: string | null
          number: string
          order_date: string
          received_date: string | null
          status: Database["public"]["Enums"]["purchase_order_status"]
          subtotal: number
          supplier_id: string | null
          tax_amount: number
          tax_rate: number
          total: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          expected_date?: string | null
          expense_id?: string | null
          id?: string
          notes?: string | null
          number: string
          order_date?: string
          received_date?: string | null
          status?: Database["public"]["Enums"]["purchase_order_status"]
          subtotal?: number
          supplier_id?: string | null
          tax_amount?: number
          tax_rate?: number
          total?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          expected_date?: string | null
          expense_id?: string | null
          id?: string
          notes?: string | null
          number?: string
          order_date?: string
          received_date?: string | null
          status?: Database["public"]["Enums"]["purchase_order_status"]
          subtotal?: number
          supplier_id?: string | null
          tax_amount?: number
          tax_rate?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          company_id: string | null
          created_at: string
          endpoint: string
          id: string
          keys_auth: string
          keys_p256dh: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          company_id?: string | null
          created_at?: string
          endpoint: string
          id?: string
          keys_auth: string
          keys_p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          company_id?: string | null
          created_at?: string
          endpoint?: string
          id?: string
          keys_auth?: string
          keys_p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_revisions: {
        Row: {
          comment: string
          company_id: string
          created_at: string
          document_id: string
          id: string
          requested_by_email: string | null
          snapshot: Json | null
          version: number
        }
        Insert: {
          comment?: string
          company_id: string
          created_at?: string
          document_id: string
          id?: string
          requested_by_email?: string | null
          snapshot?: Json | null
          version: number
        }
        Update: {
          comment?: string
          company_id?: string
          created_at?: string
          document_id?: string
          id?: string
          requested_by_email?: string | null
          snapshot?: Json | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_revisions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_revisions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_logs: {
        Row: {
          company_id: string
          created_at: string
          document_id: string
          error_message: string | null
          id: string
          provider_message_id: string | null
          recipient_email: string
          rule_id: string | null
          sent_at: string
          status: string
          subject: string
        }
        Insert: {
          company_id: string
          created_at?: string
          document_id: string
          error_message?: string | null
          id?: string
          provider_message_id?: string | null
          recipient_email: string
          rule_id?: string | null
          sent_at?: string
          status: string
          subject: string
        }
        Update: {
          company_id?: string
          created_at?: string
          document_id?: string
          error_message?: string | null
          id?: string
          provider_message_id?: string | null
          recipient_email?: string
          rule_id?: string | null
          sent_at?: string
          status?: string
          subject?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reminder_logs_rule_id_fkey"
            columns: ["rule_id"]
            isOneToOne: false
            referencedRelation: "reminder_rules"
            referencedColumns: ["id"]
          },
        ]
      }
      reminder_rules: {
        Row: {
          body: string
          company_id: string
          created_at: string
          created_by: string | null
          days_after_due: number
          id: string
          is_active: boolean
          name: string
          subject: string
          updated_at: string
        }
        Insert: {
          body: string
          company_id: string
          created_at?: string
          created_by?: string | null
          days_after_due: number
          id?: string
          is_active?: boolean
          name: string
          subject: string
          updated_at?: string
        }
        Update: {
          body?: string
          company_id?: string
          created_at?: string
          created_by?: string | null
          days_after_due?: number
          id?: string
          is_active?: boolean
          name?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reminder_rules_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      signatures: {
        Row: {
          company_id: string
          contract_id: string | null
          created_at: string
          document_id: string | null
          id: string
          ip_address: string | null
          signature_data: string
          signed_at: string
          signer_email: string | null
          signer_name: string
          user_agent: string | null
        }
        Insert: {
          company_id: string
          contract_id?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          ip_address?: string | null
          signature_data: string
          signed_at?: string
          signer_email?: string | null
          signer_name: string
          user_agent?: string | null
        }
        Update: {
          company_id?: string
          contract_id?: string | null
          created_at?: string
          document_id?: string | null
          id?: string
          ip_address?: string | null
          signature_data?: string
          signed_at?: string
          signer_email?: string | null
          signer_name?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signatures_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signatures_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "signatures_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          category: string
          company_id: string
          created_at: string
          designation: string
          id: string
          is_active: boolean
          location: string
          quantity: number
          reference: string
          supplier: string
          threshold: number
          unit: string
          unit_price: number
          updated_at: string
        }
        Insert: {
          category?: string
          company_id: string
          created_at?: string
          designation: string
          id?: string
          is_active?: boolean
          location?: string
          quantity?: number
          reference?: string
          supplier?: string
          threshold?: number
          unit?: string
          unit_price?: number
          updated_at?: string
        }
        Update: {
          category?: string
          company_id?: string
          created_at?: string
          designation?: string
          id?: string
          is_active?: boolean
          location?: string
          quantity?: number
          reference?: string
          supplier?: string
          threshold?: number
          unit?: string
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          company_id: string
          created_at: string
          id: string
          intervention_id: string | null
          movement_type: string
          notes: string
          quantity: number
          stock_item_id: string
          user_id: string | null
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          intervention_id?: string | null
          movement_type?: string
          notes?: string
          quantity: number
          stock_item_id: string
          user_id?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          intervention_id?: string | null
          movement_type?: string
          notes?: string
          quantity?: number
          stock_item_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_intervention_id_fkey"
            columns: ["intervention_id"]
            isOneToOne: false
            referencedRelation: "interventions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_stock_item_id_fkey"
            columns: ["stock_item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_plans: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          max_interventions_per_month: number
          max_storage_gb: number
          max_users: number
          name: string
          price_monthly: number
          price_yearly: number
        }
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_interventions_per_month?: number
          max_storage_gb?: number
          max_users?: number
          name: string
          price_monthly?: number
          price_yearly?: number
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          max_interventions_per_month?: number
          max_storage_gb?: number
          max_users?: number
          name?: string
          price_monthly?: number
          price_yearly?: number
        }
        Relationships: []
      }
      suppliers: {
        Row: {
          address: string | null
          company_id: string
          contact_name: string | null
          created_at: string
          email: string | null
          iban: string | null
          id: string
          is_active: boolean
          name: string
          notes: string | null
          phone: string | null
          siret: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          company_id: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          iban?: string | null
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          siret?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          company_id?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          iban?: string | null
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          siret?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      support_access_grants: {
        Row: {
          company_id: string
          created_at: string
          expires_at: string
          granted_by: string
          id: string
          reason: string
        }
        Insert: {
          company_id: string
          created_at?: string
          expires_at: string
          granted_by: string
          id?: string
          reason: string
        }
        Update: {
          company_id?: string
          created_at?: string
          expires_at?: string
          granted_by?: string
          id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_access_grants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      technician_locations: {
        Row: {
          accuracy: number | null
          company_id: string
          is_sharing: boolean
          latitude: number
          longitude: number
          updated_at: string
          user_id: string
        }
        Insert: {
          accuracy?: number | null
          company_id: string
          is_sharing?: boolean
          latitude: number
          longitude: number
          updated_at?: string
          user_id: string
        }
        Update: {
          accuracy?: number | null
          company_id?: string
          is_sharing?: boolean
          latitude?: number
          longitude?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tech_loc_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      technician_unavailabilities: {
        Row: {
          company_id: string
          created_at: string
          end_at: string
          id: string
          reason: string
          start_at: string
          type: string
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          end_at: string
          id?: string
          reason?: string
          start_at: string
          type?: string
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          end_at?: string
          id?: string
          reason?: string
          start_at?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tech_unav_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_accounts: {
        Row: {
          account_number: string
          bank_name: string
          company_id: string
          created_at: string
          currency: string
          current_balance: number
          id: string
          initial_balance: number
          is_active: boolean
          name: string
          notes: string
          type: Database["public"]["Enums"]["treasury_account_type"]
          updated_at: string
        }
        Insert: {
          account_number?: string
          bank_name?: string
          company_id: string
          created_at?: string
          currency?: string
          current_balance?: number
          id?: string
          initial_balance?: number
          is_active?: boolean
          name: string
          notes?: string
          type?: Database["public"]["Enums"]["treasury_account_type"]
          updated_at?: string
        }
        Update: {
          account_number?: string
          bank_name?: string
          company_id?: string
          created_at?: string
          currency?: string
          current_balance?: number
          id?: string
          initial_balance?: number
          is_active?: boolean
          name?: string
          notes?: string
          type?: Database["public"]["Enums"]["treasury_account_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      treasury_movements: {
        Row: {
          account_id: string
          amount: number
          client_id: string | null
          company_id: string
          created_at: string
          created_by: string | null
          description: string
          destination_account_id: string | null
          document_id: string | null
          id: string
          movement_date: string
          movement_type: Database["public"]["Enums"]["treasury_movement_type"]
          payment_method: string
          reference: string
        }
        Insert: {
          account_id: string
          amount: number
          client_id?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          description?: string
          destination_account_id?: string | null
          document_id?: string | null
          id?: string
          movement_date?: string
          movement_type: Database["public"]["Enums"]["treasury_movement_type"]
          payment_method?: string
          reference?: string
        }
        Update: {
          account_id?: string
          amount?: number
          client_id?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          destination_account_id?: string | null
          document_id?: string | null
          id?: string
          movement_date?: string
          movement_type?: Database["public"]["Enums"]["treasury_movement_type"]
          payment_method?: string
          reference?: string
        }
        Relationships: [
          {
            foreignKeyName: "treasury_movements_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "treasury_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treasury_movements_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treasury_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treasury_movements_destination_account_id_fkey"
            columns: ["destination_account_id"]
            isOneToOne: false
            referencedRelation: "treasury_accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "treasury_movements_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      activity_log_hash: {
        Args: {
          _prev: string
          _r: Database["public"]["Tables"]["activity_logs"]["Row"]
        }
        Returns: string
      }
      admin_apply_subscription_event: {
        Args: {
          _company_id: string
          _event: string
          _period?: Database["public"]["Enums"]["billing_period"]
          _period_end?: string
          _plan_id?: string
        }
        Returns: undefined
      }
      admin_run_subscription_expiries: { Args: never; Returns: number }
      admin_set_company_plan: {
        Args: { _company_id: string; _plan_id: string }
        Returns: undefined
      }
      apply_subscription_event: {
        Args: {
          _company_id: string
          _event: string
          _period?: Database["public"]["Enums"]["billing_period"]
          _period_end?: string
          _plan_id?: string
        }
        Returns: undefined
      }
      check_intervention_quota: {
        Args: { _company_id: string }
        Returns: boolean
      }
      check_user_quota: { Args: { _company_id: string }; Returns: boolean }
      current_company: { Args: never; Returns: string }
      document_canonical: { Args: { _id: string }; Returns: string }
      emit_document: { Args: { _document_id: string }; Returns: string }
      generate_contract_intervention: {
        Args: { _contract_id: string }
        Returns: string
      }
      get_my_plan: {
        Args: never
        Returns: {
          billing_period: Database["public"]["Enums"]["billing_period"]
          cancel_at_period_end: boolean
          grace_period_ends_at: string
          max_interventions_per_month: number
          max_storage_gb: number
          max_users: number
          plan_id: string
          plan_name: string
          price_monthly: number
          price_yearly: number
          subscription_end: string
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          used_interventions: number
          used_users: number
        }[]
      }
      get_user_company_id: { Args: { _user_id: string }; Returns: string }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_company_role: {
        Args: {
          _company_id: string
          _role: Database["public"]["Enums"]["app_role"]
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_member: { Args: { _company_id: string }; Returns: boolean }
      next_document_number: {
        Args: {
          _company_id: string
          _type: Database["public"]["Enums"]["document_type"]
        }
        Returns: string
      }
      next_po_number: { Args: { _company_id: string }; Returns: string }
      notify_quota_threshold: {
        Args: { _company_id: string; _kind: string }
        Returns: undefined
      }
      process_due_contracts: { Args: never; Returns: number }
      process_subscription_expiries: { Args: never; Returns: number }
      receive_purchase_order: { Args: { _po_id: string }; Returns: string }
      verify_integrity: {
        Args: { _company_id: string }
        Returns: {
          detail: string
          kind: string
          label: string
          ok: boolean
          record_id: string
        }[]
      }
    }
    Enums: {
      app_role:
        | "super_admin"
        | "admin_entreprise"
        | "technicien"
        | "assistant"
        | "manager"
        | "sales"
        | "technician"
        | "accountant"
        | "storekeeper"
      billing_period: "mensuel" | "annuel"
      document_status:
        | "brouillon"
        | "envoye"
        | "valide"
        | "annule"
        | "en_revision"
      document_type: "facture" | "devis" | "avoir" | "bon_commande"
      expense_recurrence: "aucune" | "mensuelle" | "trimestrielle" | "annuelle"
      expense_status: "brouillon" | "a_payer" | "paye" | "rejete"
      intervention_priority: "normale" | "haute" | "urgente"
      intervention_status:
        | "demande"
        | "planifiee"
        | "en_cours"
        | "terminee"
        | "annulee"
      payment_status:
        | "en_attente"
        | "paye"
        | "accepte"
        | "refuse"
        | "retard"
        | "partiel"
      purchase_order_status:
        | "brouillon"
        | "envoye"
        | "recu_partiel"
        | "recu"
        | "annule"
      service_type: "diagnostic" | "depannage"
      subscription_status: "actif" | "essai" | "impaye" | "annule" | "expire"
      treasury_account_type: "caisse" | "banque" | "mobile_money" | "cheque"
      treasury_movement_type: "encaissement" | "decaissement" | "virement"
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
    Enums: {
      app_role: [
        "super_admin",
        "admin_entreprise",
        "technicien",
        "assistant",
        "manager",
        "sales",
        "technician",
        "accountant",
        "storekeeper",
      ],
      billing_period: ["mensuel", "annuel"],
      document_status: [
        "brouillon",
        "envoye",
        "valide",
        "annule",
        "en_revision",
      ],
      document_type: ["facture", "devis", "avoir", "bon_commande"],
      expense_recurrence: ["aucune", "mensuelle", "trimestrielle", "annuelle"],
      expense_status: ["brouillon", "a_payer", "paye", "rejete"],
      intervention_priority: ["normale", "haute", "urgente"],
      intervention_status: [
        "demande",
        "planifiee",
        "en_cours",
        "terminee",
        "annulee",
      ],
      payment_status: [
        "en_attente",
        "paye",
        "accepte",
        "refuse",
        "retard",
        "partiel",
      ],
      purchase_order_status: [
        "brouillon",
        "envoye",
        "recu_partiel",
        "recu",
        "annule",
      ],
      service_type: ["diagnostic", "depannage"],
      subscription_status: ["actif", "essai", "impaye", "annule", "expire"],
      treasury_account_type: ["caisse", "banque", "mobile_money", "cheque"],
      treasury_movement_type: ["encaissement", "decaissement", "virement"],
    },
  },
} as const
