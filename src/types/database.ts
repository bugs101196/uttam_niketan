export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      academic_years: {
        Row: {
          created_at: string;
          end_date: string;
          id: string;
          is_active: boolean;
          name: string;
          school_id: string;
          start_date: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          end_date: string;
          id?: string;
          is_active?: boolean;
          name: string;
          school_id: string;
          start_date: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          end_date?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          school_id?: string;
          start_date?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "academic_years_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance_records: {
        Row: {
          id: string;
          marked_at: string;
          marked_by: string;
          section_id: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          marked_at?: string;
          marked_by: string;
          section_id: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          marked_at?: string;
          marked_by?: string;
          section_id?: string;
          session_id?: string;
          status?: Database["public"]["Enums"]["attendance_status"];
          student_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_records_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_records_session_id_section_id_fkey";
            columns: ["session_id", "section_id"];
            isOneToOne: false;
            referencedRelation: "attendance_sessions";
            referencedColumns: ["id", "section_id"];
          },
          {
            foreignKeyName: "attendance_records_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      attendance_sessions: {
        Row: {
          attendance_date: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attendance_date: string;
          created_at?: string;
          created_by: string;
          id?: string;
          locked_at?: string | null;
          school_id: string;
          section_id: string;
          status?: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
        };
        Update: {
          attendance_date?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          locked_at?: string | null;
          school_id?: string;
          section_id?: string;
          status?: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_sessions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_sessions_section_id_school_id_fkey";
            columns: ["section_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "sections";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "attendance_sessions_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string | null;
          entity_type: string;
          id: number;
          school_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type: string;
          id?: never;
          school_id: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string | null;
          entity_type?: string;
          id?: never;
          school_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_logs_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      classes: {
        Row: {
          academic_year_id: string;
          created_at: string;
          id: string;
          name: string;
          school_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          created_at?: string;
          id?: string;
          name: string;
          school_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          school_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "classes_academic_year_id_school_id_fkey";
            columns: ["academic_year_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "academic_years";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      coaching_attendance_records: {
        Row: {
          batch_id: string;
          id: string;
          marked_at: string;
          marked_by: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          id?: string;
          marked_at?: string;
          marked_by: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at?: string;
        };
        Update: {
          batch_id?: string;
          id?: string;
          marked_at?: string;
          marked_by?: string;
          session_id?: string;
          status?: Database["public"]["Enums"]["attendance_status"];
          student_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coaching_attendance_records_session_id_batch_id_fkey";
            columns: ["session_id", "batch_id"];
            isOneToOne: false;
            referencedRelation: "coaching_attendance_sessions";
            referencedColumns: ["id", "batch_id"];
          },
          {
            foreignKeyName: "coaching_attendance_records_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coaching_attendance_records_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      coaching_attendance_sessions: {
        Row: {
          attendance_date: string;
          batch_id: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attendance_date: string;
          batch_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          locked_at?: string | null;
          school_id: string;
          status?: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
        };
        Update: {
          attendance_date?: string;
          batch_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          locked_at?: string | null;
          school_id?: string;
          status?: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coaching_attendance_sessions_batch_id_school_id_fkey";
            columns: ["batch_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "coaching_batches";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "coaching_attendance_sessions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coaching_attendance_sessions_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      coaching_batch_teachers: {
        Row: {
          academic_year_id: string;
          batch_id: string;
          created_at: string;
          id: string;
          school_id: string;
          teacher_id: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          batch_id: string;
          created_at?: string;
          id?: string;
          school_id: string;
          teacher_id: string;
        };
        Update: {
          academic_year_id?: string;
          batch_id?: string;
          created_at?: string;
          id?: string;
          school_id?: string;
          teacher_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coaching_batch_teachers_teacher_id_school_id_fkey";
            columns: ["teacher_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "coaching_batch_teachers_batch_id_school_id_academic_year_id_fkey";
            columns: ["batch_id", "school_id", "academic_year_id"];
            isOneToOne: false;
            referencedRelation: "coaching_batches";
            referencedColumns: ["id", "school_id", "academic_year_id"];
          },
        ];
      };
      coaching_batches: {
        Row: {
          academic_year_id: string;
          created_at: string;
          fee_head_id: string | null;
          id: string;
          name: string;
          school_id: string;
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          created_at?: string;
          fee_head_id?: string | null;
          id?: string;
          name: string;
          school_id: string;
          subject: string;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          created_at?: string;
          fee_head_id?: string | null;
          id?: string;
          name?: string;
          school_id?: string;
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coaching_batches_academic_year_id_school_id_fkey";
            columns: ["academic_year_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "academic_years";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "coaching_batches_fee_head_id_school_id_fkey";
            columns: ["fee_head_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "fee_heads";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      coaching_enrollments: {
        Row: {
          batch_id: string;
          enrolled_at: string;
          id: string;
          is_active: boolean;
          school_id: string;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          batch_id: string;
          enrolled_at?: string;
          id?: string;
          is_active?: boolean;
          school_id: string;
          student_id: string;
        };
        Update: {
          batch_id?: string;
          enrolled_at?: string;
          id?: string;
          is_active?: boolean;
          school_id?: string;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "coaching_enrollments_batch_id_school_id_fkey";
            columns: ["batch_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "coaching_batches";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "coaching_enrollments_student_id_school_id_fkey";
            columns: ["student_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      exam_mark_sessions: {
        Row: {
          created_at: string;
          created_by: string;
          exam_subject_id: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          exam_subject_id: string;
          id?: string;
          locked_at?: string | null;
          school_id: string;
          section_id: string;
          status?: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          exam_subject_id?: string;
          id?: string;
          locked_at?: string | null;
          school_id?: string;
          section_id?: string;
          status?: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at?: string | null;
          submitted_by?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exam_mark_sessions_exam_subject_id_school_id_fkey";
            columns: ["exam_subject_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "exam_subjects";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "exam_mark_sessions_section_id_school_id_fkey";
            columns: ["section_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "sections";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "exam_mark_sessions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_mark_sessions_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exam_marks: {
        Row: {
          id: string;
          marked_at: string;
          marked_by: string;
          obtained_marks: number;
          section_id: string;
          session_id: string;
          student_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          marked_at?: string;
          marked_by: string;
          obtained_marks: number;
          section_id: string;
          session_id: string;
          student_id: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          marked_at?: string;
          marked_by?: string;
          obtained_marks?: number;
          section_id?: string;
          session_id?: string;
          student_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exam_marks_session_id_section_id_fkey";
            columns: ["session_id", "section_id"];
            isOneToOne: false;
            referencedRelation: "exam_mark_sessions";
            referencedColumns: ["id", "section_id"];
          },
          {
            foreignKeyName: "exam_marks_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_marks_marked_by_fkey";
            columns: ["marked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exam_student_remarks: {
        Row: {
          entered_by: string;
          exam_id: string;
          id: string;
          remark: string;
          school_id: string;
          section_id: string;
          student_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          entered_by: string;
          exam_id: string;
          id?: string;
          remark: string;
          school_id: string;
          section_id: string;
          student_id: string;
          updated_at?: string;
        };
        Update: {
          entered_by?: string;
          exam_id?: string;
          id?: string;
          remark?: string;
          school_id?: string;
          section_id?: string;
          student_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exam_student_remarks_exam_id_school_id_fkey";
            columns: ["exam_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "exams";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "exam_student_remarks_section_id_school_id_fkey";
            columns: ["section_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "sections";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "exam_student_remarks_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "exam_student_remarks_entered_by_fkey";
            columns: ["entered_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      exam_subjects: {
        Row: {
          academic_year_id: string;
          class_id: string;
          created_at: string;
          exam_id: string;
          id: string;
          max_marks: number;
          school_id: string;
          sort_order: number;
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          class_id: string;
          created_at?: string;
          exam_id: string;
          id?: string;
          max_marks: number;
          school_id: string;
          sort_order?: number;
          subject: string;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          class_id?: string;
          created_at?: string;
          exam_id?: string;
          id?: string;
          max_marks?: number;
          school_id?: string;
          sort_order?: number;
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exam_subjects_exam_id_school_id_fkey";
            columns: ["exam_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "exams";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "exam_subjects_class_id_school_id_academic_year_id_fkey";
            columns: ["class_id", "school_id", "academic_year_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id", "school_id", "academic_year_id"];
          },
        ];
      };
      exams: {
        Row: {
          academic_year_id: string;
          created_at: string;
          id: string;
          name: string;
          pass_percentage: number;
          school_id: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          created_at?: string;
          id?: string;
          name: string;
          pass_percentage?: number;
          school_id: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          pass_percentage?: number;
          school_id?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "exams_academic_year_id_school_id_fkey";
            columns: ["academic_year_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "academic_years";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "exams_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      fee_concessions: {
        Row: {
          created_at: string;
          created_by: string;
          fee_head_id: string;
          id: string;
          is_active: boolean;
          kind: Database["public"]["Enums"]["concession_kind"];
          reason: string;
          school_id: string;
          student_id: string;
          updated_at: string;
          value: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          fee_head_id: string;
          id?: string;
          is_active?: boolean;
          kind: Database["public"]["Enums"]["concession_kind"];
          reason: string;
          school_id: string;
          student_id: string;
          updated_at?: string;
          value: number;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          fee_head_id?: string;
          id?: string;
          is_active?: boolean;
          kind?: Database["public"]["Enums"]["concession_kind"];
          reason?: string;
          school_id?: string;
          student_id?: string;
          updated_at?: string;
          value?: number;
        };
        Relationships: [
          {
            foreignKeyName: "fee_concessions_student_id_school_id_fkey";
            columns: ["student_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "fee_concessions_fee_head_id_school_id_fkey";
            columns: ["fee_head_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "fee_heads";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "fee_concessions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      fee_heads: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          name_hi: string | null;
          school_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          name_hi?: string | null;
          school_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          name_hi?: string | null;
          school_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fee_heads_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      fee_payments: {
        Row: {
          amount: number;
          created_at: string;
          gateway: string | null;
          gateway_order_id: string | null;
          gateway_payload: Json | null;
          gateway_payment_id: string | null;
          id: string;
          invoice_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          note: string | null;
          received_by: string | null;
          recorded_via: string;
          reversed_payment_id: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["payment_status"];
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          gateway?: string | null;
          gateway_order_id?: string | null;
          gateway_payload?: Json | null;
          gateway_payment_id?: string | null;
          id?: string;
          invoice_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          note?: string | null;
          received_by?: string | null;
          recorded_via: string;
          reversed_payment_id?: string | null;
          school_id: string;
          status?: Database["public"]["Enums"]["payment_status"];
        };
        Update: {
          amount?: number;
          created_at?: string;
          gateway?: string | null;
          gateway_order_id?: string | null;
          gateway_payload?: Json | null;
          gateway_payment_id?: string | null;
          id?: string;
          invoice_id?: string;
          method?: Database["public"]["Enums"]["payment_method"];
          note?: string | null;
          received_by?: string | null;
          recorded_via?: string;
          reversed_payment_id?: string | null;
          school_id?: string;
          status?: Database["public"]["Enums"]["payment_status"];
        };
        Relationships: [
          {
            foreignKeyName: "fee_payments_invoice_id_school_id_fkey";
            columns: ["invoice_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "student_invoices";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "fee_payments_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fee_payments_reversed_payment_id_fkey";
            columns: ["reversed_payment_id"];
            isOneToOne: false;
            referencedRelation: "fee_payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fee_payments_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      fee_refunds: {
        Row: {
          amount: number;
          approved_by: string;
          created_at: string;
          id: string;
          payment_id: string;
          reason: string;
          school_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          approved_by: string;
          created_at?: string;
          id?: string;
          payment_id: string;
          reason: string;
          school_id: string;
        };
        Update: {
          amount?: number;
          approved_by?: string;
          created_at?: string;
          id?: string;
          payment_id?: string;
          reason?: string;
          school_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fee_refunds_payment_id_school_id_fkey";
            columns: ["payment_id", "school_id"];
            isOneToOne: true;
            referencedRelation: "fee_payments";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "fee_refunds_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      fee_reminder_jobs: {
        Row: {
          attempts: number;
          created_at: string;
          dedupe_key: string;
          delivered_at: string | null;
          failed_at: string | null;
          id: string;
          invoice_id: string;
          last_error: string | null;
          max_attempts: number;
          next_attempt_at: string;
          provider_message_id: string | null;
          read_at: string | null;
          recipient_phone: string;
          school_id: string;
          sent_at: string | null;
          status: Database["public"]["Enums"]["notification_status"];
          student_id: string;
          template_language: Database["public"]["Enums"]["app_language"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          dedupe_key: string;
          delivered_at?: string | null;
          failed_at?: string | null;
          id?: string;
          invoice_id: string;
          last_error?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          read_at?: string | null;
          recipient_phone: string;
          school_id: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_status"];
          student_id: string;
          template_language: Database["public"]["Enums"]["app_language"];
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          dedupe_key?: string;
          delivered_at?: string | null;
          failed_at?: string | null;
          id?: string;
          invoice_id?: string;
          last_error?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          read_at?: string | null;
          recipient_phone?: string;
          school_id?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_status"];
          student_id?: string;
          template_language?: Database["public"]["Enums"]["app_language"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fee_reminder_jobs_invoice_id_school_id_fkey";
            columns: ["invoice_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "student_invoices";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "fee_reminder_jobs_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "fee_reminder_jobs_student_id_school_id_fkey";
            columns: ["student_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      fee_structures: {
        Row: {
          academic_year_id: string;
          amount: number;
          class_id: string;
          created_at: string;
          fee_head_id: string;
          id: string;
          school_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          amount: number;
          class_id: string;
          created_at?: string;
          fee_head_id: string;
          id?: string;
          school_id: string;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          amount?: number;
          class_id?: string;
          created_at?: string;
          fee_head_id?: string;
          id?: string;
          school_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fee_structures_class_id_school_id_academic_year_id_fkey";
            columns: ["class_id", "school_id", "academic_year_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id", "school_id", "academic_year_id"];
          },
          {
            foreignKeyName: "fee_structures_fee_head_id_school_id_fkey";
            columns: ["fee_head_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "fee_heads";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      grade_scales: {
        Row: {
          created_at: string;
          grade_label: string;
          id: string;
          max_percentage: number;
          min_percentage: number;
          school_id: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          grade_label: string;
          id?: string;
          max_percentage: number;
          min_percentage: number;
          school_id: string;
          sort_order?: number;
        };
        Update: {
          created_at?: string;
          grade_label?: string;
          id?: string;
          max_percentage?: number;
          min_percentage?: number;
          school_id?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "grade_scales_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      guardian_students: {
        Row: {
          created_at: string;
          guardian_id: string;
          relationship: string | null;
          student_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          guardian_id: string;
          relationship?: string | null;
          student_id: string;
        };
        Update: {
          created_at?: string;
          guardian_id?: string;
          relationship?: string | null;
          student_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "guardian_students_guardian_id_fkey";
            columns: ["guardian_id"];
            isOneToOne: false;
            referencedRelation: "guardians";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "guardian_students_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      guardians: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          phone: string;
          preferred_language: Database["public"]["Enums"]["app_language"];
          school_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          phone: string;
          preferred_language?: Database["public"]["Enums"]["app_language"];
          school_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          phone?: string;
          preferred_language?: Database["public"]["Enums"]["app_language"];
          school_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "guardians_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      homework: {
        Row: {
          created_at: string;
          created_by: string;
          description_en: string;
          description_hi: string;
          due_date: string;
          id: string;
          school_id: string;
          section_id: string;
          subject: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by: string;
          description_en: string;
          description_hi: string;
          due_date: string;
          id?: string;
          school_id: string;
          section_id: string;
          subject: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          description_en?: string;
          description_hi?: string;
          due_date?: string;
          id?: string;
          school_id?: string;
          section_id?: string;
          subject?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "homework_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "homework_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "homework_section_id_fkey";
            columns: ["section_id"];
            isOneToOne: false;
            referencedRelation: "sections";
            referencedColumns: ["id"];
          },
        ];
      };
      invoice_items: {
        Row: {
          amount: number;
          concession_id: string | null;
          fee_head_id: string;
          invoice_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          concession_id?: string | null;
          fee_head_id: string;
          invoice_id: string;
        };
        Update: {
          amount?: number;
          concession_id?: string | null;
          fee_head_id?: string;
          invoice_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invoice_items_fee_head_id_fkey";
            columns: ["fee_head_id"];
            isOneToOne: false;
            referencedRelation: "fee_heads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_items_invoice_id_fkey";
            columns: ["invoice_id"];
            isOneToOne: false;
            referencedRelation: "student_invoices";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "invoice_items_concession_id_fkey";
            columns: ["concession_id"];
            isOneToOne: false;
            referencedRelation: "fee_concessions";
            referencedColumns: ["id"];
          },
        ];
      };
      notices: {
        Row: {
          body_en: string;
          body_hi: string;
          created_at: string;
          created_by: string | null;
          highlight_until: string | null;
          id: string;
          is_published: boolean;
          notice_date: string;
          school_id: string;
          title_en: string;
          title_hi: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          body_en: string;
          body_hi: string;
          created_at?: string;
          created_by?: string | null;
          highlight_until?: string | null;
          id?: string;
          is_published?: boolean;
          notice_date: string;
          school_id: string;
          title_en: string;
          title_hi: string;
          updated_at?: string;
        };
        Update: {
          body_en?: string;
          body_hi?: string;
          created_at?: string;
          created_by?: string | null;
          highlight_until?: string | null;
          id?: string;
          is_published?: boolean;
          notice_date?: string;
          school_id?: string;
          title_en?: string;
          title_hi?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notices_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notices_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_jobs: {
        Row: {
          attempts: number;
          attendance_date: string;
          attendance_record_id: string;
          created_at: string;
          dedupe_key: string;
          delivered_at: string | null;
          failed_at: string | null;
          id: string;
          last_error: string | null;
          max_attempts: number;
          next_attempt_at: string;
          provider_message_id: string | null;
          read_at: string | null;
          recipient_phone: string;
          school_id: string;
          sent_at: string | null;
          status: Database["public"]["Enums"]["notification_status"];
          student_id: string;
          template_language: Database["public"]["Enums"]["app_language"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          attendance_date: string;
          attendance_record_id: string;
          created_at?: string;
          dedupe_key: string;
          delivered_at?: string | null;
          failed_at?: string | null;
          id?: string;
          last_error?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          read_at?: string | null;
          recipient_phone: string;
          school_id: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_status"];
          student_id: string;
          template_language: Database["public"]["Enums"]["app_language"];
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          attendance_date?: string;
          attendance_record_id?: string;
          created_at?: string;
          dedupe_key?: string;
          delivered_at?: string | null;
          failed_at?: string | null;
          id?: string;
          last_error?: string | null;
          max_attempts?: number;
          next_attempt_at?: string;
          provider_message_id?: string | null;
          read_at?: string | null;
          recipient_phone?: string;
          school_id?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_status"];
          student_id?: string;
          template_language?: Database["public"]["Enums"]["app_language"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_jobs_attendance_record_id_fkey";
            columns: ["attendance_record_id"];
            isOneToOne: false;
            referencedRelation: "attendance_records";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_jobs_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_jobs_student_id_fkey";
            columns: ["student_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_orders: {
        Row: {
          amount: number;
          created_at: string;
          gateway_order_id: string;
          guardian_id: string;
          id: string;
          invoice_id: string;
          school_id: string;
          status: Database["public"]["Enums"]["payment_order_status"];
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          gateway_order_id: string;
          guardian_id: string;
          id?: string;
          invoice_id: string;
          school_id: string;
          status?: Database["public"]["Enums"]["payment_order_status"];
        };
        Update: {
          amount?: number;
          created_at?: string;
          gateway_order_id?: string;
          guardian_id?: string;
          id?: string;
          invoice_id?: string;
          school_id?: string;
          status?: Database["public"]["Enums"]["payment_order_status"];
        };
        Relationships: [
          {
            foreignKeyName: "payment_orders_guardian_id_fkey";
            columns: ["guardian_id"];
            isOneToOne: false;
            referencedRelation: "guardians";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_orders_invoice_id_school_id_fkey";
            columns: ["invoice_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "student_invoices";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["app_role"];
          school_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          role: Database["public"]["Enums"]["app_role"];
          school_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          school_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      schools: {
        Row: {
          created_at: string;
          default_language: Database["public"]["Enums"]["app_language"];
          id: string;
          late_fee_grace_days: number;
          late_fee_percentage: number;
          name: string;
          name_hi: string | null;
          timezone: string;
          updated_at: string;
          website_theme: string;
          whatsapp_enabled: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          default_language?: Database["public"]["Enums"]["app_language"];
          id?: string;
          late_fee_grace_days?: number;
          late_fee_percentage?: number;
          name: string;
          name_hi?: string | null;
          timezone?: string;
          updated_at?: string;
          website_theme?: string;
          whatsapp_enabled?: boolean;
        };
        Update: {
          created_at?: string;
          default_language?: Database["public"]["Enums"]["app_language"];
          id?: string;
          late_fee_grace_days?: number;
          late_fee_percentage?: number;
          name?: string;
          name_hi?: string | null;
          timezone?: string;
          updated_at?: string;
          website_theme?: string;
          whatsapp_enabled?: boolean;
        };
        Relationships: [];
      };
      sections: {
        Row: {
          academic_year_id: string;
          class_id: string;
          created_at: string;
          id: string;
          name: string;
          school_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          class_id: string;
          created_at?: string;
          id?: string;
          name: string;
          school_id: string;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          class_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          school_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sections_class_id_school_id_academic_year_id_fkey";
            columns: ["class_id", "school_id", "academic_year_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id", "school_id", "academic_year_id"];
          },
        ];
      };
      student_guardian_contacts: {
        Row: {
          created_at: string;
          guardian_name: string | null;
          guardian_phone: string | null;
          school_id: string;
          student_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          guardian_name?: string | null;
          guardian_phone?: string | null;
          school_id: string;
          student_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          guardian_name?: string | null;
          guardian_phone?: string | null;
          school_id?: string;
          student_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_guardian_contacts_student_id_school_id_fkey";
            columns: ["student_id", "school_id"];
            isOneToOne: true;
            referencedRelation: "students";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "student_guardian_contacts_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
        ];
      };
      student_invoices: {
        Row: {
          academic_year_id: string;
          created_at: string;
          due_date: string | null;
          id: string;
          label: string;
          school_id: string;
          status: Database["public"]["Enums"]["invoice_status"];
          student_id: string;
          total_amount: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          label: string;
          school_id: string;
          status?: Database["public"]["Enums"]["invoice_status"];
          student_id: string;
          total_amount: number;
          updated_at?: string;
        };
        Update: {
          academic_year_id?: string;
          created_at?: string;
          due_date?: string | null;
          id?: string;
          label?: string;
          school_id?: string;
          status?: Database["public"]["Enums"]["invoice_status"];
          student_id?: string;
          total_amount?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "student_invoices_academic_year_id_school_id_fkey";
            columns: ["academic_year_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "academic_years";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "student_invoices_student_id_school_id_fkey";
            columns: ["student_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "students";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
      students: {
        Row: {
          admission_no: string;
          class_id: string;
          created_at: string;
          enrollment_status: Database["public"]["Enums"]["enrollment_status"];
          full_name: string;
          guardian_notifications_consent: boolean;
          id: string;
          preferred_language: Database["public"]["Enums"]["app_language"];
          roll_no: number | null;
          school_id: string;
          section_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          admission_no: string;
          class_id: string;
          created_at?: string;
          enrollment_status?: Database["public"]["Enums"]["enrollment_status"];
          full_name: string;
          guardian_notifications_consent?: boolean;
          id?: string;
          preferred_language?: Database["public"]["Enums"]["app_language"];
          roll_no?: number | null;
          school_id: string;
          section_id: string;
          updated_at?: string;
        };
        Update: {
          admission_no?: string;
          class_id?: string;
          created_at?: string;
          enrollment_status?: Database["public"]["Enums"]["enrollment_status"];
          full_name?: string;
          guardian_notifications_consent?: boolean;
          id?: string;
          preferred_language?: Database["public"]["Enums"]["app_language"];
          roll_no?: number | null;
          school_id?: string;
          section_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "students_class_id_school_id_fkey";
            columns: ["class_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "classes";
            referencedColumns: ["id", "school_id"];
          },
          {
            foreignKeyName: "students_school_id_fkey";
            columns: ["school_id"];
            isOneToOne: false;
            referencedRelation: "schools";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "students_section_id_class_id_fkey";
            columns: ["section_id", "class_id"];
            isOneToOne: false;
            referencedRelation: "sections";
            referencedColumns: ["id", "class_id"];
          },
        ];
      };
      teacher_assignments: {
        Row: {
          academic_year_id: string;
          created_at: string;
          id: string;
          school_id: string;
          section_id: string;
          teacher_id: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year_id: string;
          created_at?: string;
          id?: string;
          school_id: string;
          section_id: string;
          teacher_id: string;
        };
        Update: {
          academic_year_id?: string;
          created_at?: string;
          id?: string;
          school_id?: string;
          section_id?: string;
          teacher_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "teacher_assignments_section_id_school_id_academic_year_id_fkey";
            columns: ["section_id", "school_id", "academic_year_id"];
            isOneToOne: false;
            referencedRelation: "sections";
            referencedColumns: ["id", "school_id", "academic_year_id"];
          },
          {
            foreignKeyName: "teacher_assignments_teacher_id_school_id_fkey";
            columns: ["teacher_id", "school_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id", "school_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      apply_whatsapp_status: {
        Args: { p_at?: string; p_error?: string; p_provider_message_id: string; p_status: string };
        Returns: boolean;
      };
      claim_fee_reminder_jobs: {
        Args: { p_limit?: number };
        Returns: {
          attempts: number;
          balance: number;
          class_label: string;
          due_date: string;
          id: string;
          invoice_label: string;
          recipient_phone: string;
          student_name: string;
          template_language: Database["public"]["Enums"]["app_language"];
        }[];
      };
      claim_notification_jobs: {
        Args: { p_limit?: number };
        Returns: {
          attempts: number;
          attendance_date: string;
          class_label: string;
          id: string;
          recipient_phone: string;
          student_name: string;
          template_language: Database["public"]["Enums"]["app_language"];
        }[];
      };
      complete_fee_reminder_job: {
        Args: { p_error?: string; p_job_id: string; p_outcome: string; p_provider_message_id?: string };
        Returns: undefined;
      };
      complete_notification_job: {
        Args: { p_error?: string; p_job_id: string; p_outcome: string; p_provider_message_id?: string };
        Returns: undefined;
      };
      copy_class_structure: { Args: { p_from_year: string; p_to_year: string }; Returns: number };
      correct_attendance_record: {
        Args: {
          p_reason: string;
          p_session_id: string;
          p_status: Database["public"]["Enums"]["attendance_status"];
          p_student_id: string;
        };
        Returns: {
          id: string;
          marked_at: string;
          marked_by: string;
          section_id: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "attendance_records";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      correct_coaching_attendance_record: {
        Args: {
          p_reason: string;
          p_session_id: string;
          p_status: Database["public"]["Enums"]["attendance_status"];
          p_student_id: string;
        };
        Returns: {
          batch_id: string;
          id: string;
          marked_at: string;
          marked_by: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          student_id: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "coaching_attendance_records";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      correct_exam_mark: {
        Args: { p_obtained_marks: number; p_reason: string; p_session_id: string; p_student_id: string };
        Returns: {
          id: string;
          marked_at: string;
          marked_by: string;
          obtained_marks: number;
          section_id: string;
          session_id: string;
          student_id: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "exam_marks";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_invoice: {
        Args: { p_due_date?: string; p_label: string; p_student_id: string };
        Returns: {
          academic_year_id: string;
          created_at: string;
          due_date: string | null;
          id: string;
          label: string;
          school_id: string;
          status: Database["public"]["Enums"]["invoice_status"];
          student_id: string;
          total_amount: number;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "student_invoices";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_payment_order: {
        Args: { p_expected_amount: number; p_gateway_order_id: string; p_invoice_id: string };
        Returns: {
          amount: number;
          created_at: string;
          gateway_order_id: string;
          guardian_id: string;
          id: string;
          invoice_id: string;
          school_id: string;
          status: Database["public"]["Enums"]["payment_order_status"];
        };
        SetofOptions: {
          from: "*";
          to: "payment_orders";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      get_report_card: { Args: { p_exam_id: string; p_student_id: string }; Returns: Json };
      lock_attendance_session: {
        Args: { p_session_id: string };
        Returns: {
          attendance_date: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "attendance_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_coaching_attendance_session: {
        Args: { p_session_id: string };
        Returns: {
          attendance_date: string;
          batch_id: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "coaching_attendance_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      lock_exam_mark_session: {
        Args: { p_session_id: string };
        Returns: {
          created_at: string;
          created_by: string;
          exam_subject_id: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "exam_mark_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      open_attendance_session: {
        Args: { p_date: string; p_section_id: string };
        Returns: {
          attendance_date: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "attendance_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      open_coaching_attendance_session: {
        Args: { p_batch_id: string; p_date: string };
        Returns: {
          attendance_date: string;
          batch_id: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "coaching_attendance_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      open_exam_mark_session: {
        Args: { p_exam_subject_id: string; p_section_id: string };
        Returns: {
          created_at: string;
          created_by: string;
          exam_subject_id: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "exam_mark_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      promote_students: {
        Args: { p_decisions: Json; p_target_year_id: string };
        Returns: Json;
      };
      published_notices: {
        Args: Record<PropertyKey, never>;
        Returns: {
          body_en: string;
          body_hi: string;
          created_at: string;
          created_by: string | null;
          highlight_until: string | null;
          id: string;
          is_published: boolean;
          notice_date: string;
          school_id: string;
          title_en: string;
          title_hi: string;
          updated_at: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "notices";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      record_cash_payment: {
        Args: { p_amount: number; p_invoice_id: string; p_note: string };
        Returns: {
          amount: number;
          created_at: string;
          gateway: string | null;
          gateway_order_id: string | null;
          gateway_payload: Json | null;
          gateway_payment_id: string | null;
          id: string;
          invoice_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          note: string | null;
          received_by: string | null;
          recorded_via: string;
          reversed_payment_id: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["payment_status"];
        };
        SetofOptions: {
          from: "*";
          to: "fee_payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_online_payment: {
        Args: { p_gateway_order_id: string; p_gateway_payment_id: string; p_gateway_signature: string };
        Returns: {
          amount: number;
          created_at: string;
          gateway: string | null;
          gateway_order_id: string | null;
          gateway_payload: Json | null;
          gateway_payment_id: string | null;
          id: string;
          invoice_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          note: string | null;
          received_by: string | null;
          recorded_via: string;
          reversed_payment_id: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["payment_status"];
        };
        SetofOptions: {
          from: "*";
          to: "fee_payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_refund: {
        Args: { p_amount: number; p_invoice_id: string; p_reason: string };
        Returns: {
          amount: number;
          approved_by: string;
          created_at: string;
          id: string;
          payment_id: string;
          reason: string;
          school_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "fee_refunds";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reverse_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: {
          amount: number;
          created_at: string;
          gateway: string | null;
          gateway_order_id: string | null;
          gateway_payload: Json | null;
          gateway_payment_id: string | null;
          id: string;
          invoice_id: string;
          method: Database["public"]["Enums"]["payment_method"];
          note: string | null;
          received_by: string | null;
          recorded_via: string;
          reversed_payment_id: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["payment_status"];
        };
        SetofOptions: {
          from: "*";
          to: "fee_payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      save_attendance_draft: { Args: { p_records: Json; p_session_id: string }; Returns: number };
      save_coaching_attendance_draft: { Args: { p_records: Json; p_session_id: string }; Returns: number };
      save_exam_marks_draft: { Args: { p_records: Json; p_session_id: string }; Returns: number };
      scan_overdue_invoices_for_late_fees: { Args: Record<PropertyKey, never>; Returns: number };
      scan_overdue_invoices_for_reminders: { Args: Record<PropertyKey, never>; Returns: number };
      set_active_academic_year: {
        Args: { p_year_id: string };
        Returns: {
          created_at: string;
          end_date: string;
          id: string;
          is_active: boolean;
          name: string;
          school_id: string;
          start_date: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "academic_years";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      submit_attendance_session: {
        Args: { p_records: Json; p_session_id: string };
        Returns: {
          attendance_date: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "attendance_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      submit_coaching_attendance_session: {
        Args: { p_records: Json; p_session_id: string };
        Returns: {
          attendance_date: string;
          batch_id: string;
          created_at: string;
          created_by: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "coaching_attendance_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      submit_exam_marks: {
        Args: { p_records: Json; p_session_id: string };
        Returns: {
          created_at: string;
          created_by: string;
          exam_subject_id: string;
          id: string;
          locked_at: string | null;
          school_id: string;
          section_id: string;
          status: Database["public"]["Enums"]["attendance_session_status"];
          submitted_at: string | null;
          submitted_by: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "exam_mark_sessions";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      upsert_exam_remark: {
        Args: { p_exam_id: string; p_remark: string; p_student_id: string };
        Returns: {
          entered_by: string;
          exam_id: string;
          id: string;
          remark: string;
          school_id: string;
          section_id: string;
          student_id: string;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "exam_student_remarks";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      website_theme: { Args: Record<PropertyKey, never>; Returns: string };
    };
    Enums: {
      app_language: "en" | "hi";
      app_role: "admin" | "teacher" | "office";
      attendance_session_status: "draft" | "submitted" | "locked";
      attendance_status: "present" | "absent" | "late" | "excused";
      concession_kind: "amount" | "percentage";
      enrollment_status: "active" | "inactive" | "transferred";
      invoice_status: "unpaid" | "partial" | "paid" | "waived";
      notification_status: "queued" | "processing" | "sent" | "delivered" | "read" | "failed" | "cancelled" | "skipped";
      payment_method: "cash" | "online";
      payment_order_status: "created" | "consumed";
      payment_status: "completed" | "reversed";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_language: ["en", "hi"],
      app_role: ["admin", "teacher", "office"],
      attendance_session_status: ["draft", "submitted", "locked"],
      attendance_status: ["present", "absent", "late", "excused"],
      concession_kind: ["amount", "percentage"],
      enrollment_status: ["active", "inactive", "transferred"],
      invoice_status: ["unpaid", "partial", "paid", "waived"],
      notification_status: ["queued", "processing", "sent", "delivered", "read", "failed", "cancelled", "skipped"],
      payment_method: ["cash", "online"],
      payment_order_status: ["created", "consumed"],
      payment_status: ["completed", "reversed"],
    },
  },
} as const;
