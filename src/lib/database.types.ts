export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type SupportMode = 'vent' | 'solve' | 'distract' | 'none'
export type PartnerRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'
export type PingType = 'thinking_of_you' | 'good_morning' | 'good_night'

export type Profile = {
  id: string
  username: string | null
  display_name: string
  avatar_url: string | null
  timezone: string
  city: string | null
  mood_status: string | null
  social_battery: number | null
  support_mode: SupportMode
  cool_down_until: string | null
  quiet_hours_start: string | null
  quiet_hours_end: string | null
  couple_id: string | null
  updated_at: string
}

export type Couple = {
  id: string
  invite_code: string
  anniversary_date: string | null
  next_reunion_at: string | null
  theme_preset: string
  created_at: string
}

export type PartnerRequest = {
  id: string
  sender_id: string
  receiver_id: string
  status: PartnerRequestStatus
  created_at: string
}

export type PartnerRequestWithProfiles = PartnerRequest & {
  sender_username: string | null
  sender_display_name: string
  sender_avatar_url: string | null
  receiver_username: string | null
  receiver_display_name: string
  receiver_avatar_url: string | null
}

export type Ping = {
  id: string
  couple_id: string
  sender_id: string
  type: PingType
  message: string | null
  created_at: string
}

export interface Database {
  public: {
    Tables: {
      couples: {
        Row: Couple
        Insert: { id?: string; invite_code: string; anniversary_date?: string | null; next_reunion_at?: string | null; theme_preset?: string; created_at?: string }
        Update: Partial<Database['public']['Tables']['couples']['Insert']>
        Relationships: []
      }
      profiles: {
        Row: Profile
        Insert: { id: string; username?: string | null; display_name?: string; avatar_url?: string | null; timezone?: string; city?: string | null; mood_status?: string | null; social_battery?: number | null; support_mode?: SupportMode; cool_down_until?: string | null; quiet_hours_start?: string | null; quiet_hours_end?: string | null; couple_id?: string | null; updated_at?: string }
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
        Relationships: []
      }
      partner_requests: {
        Row: PartnerRequest
        Insert: { id?: string; sender_id: string; receiver_id: string; status?: PartnerRequestStatus; created_at?: string }
        Update: Partial<Database['public']['Tables']['partner_requests']['Insert']>
        Relationships: []
      }
      pings: {
        Row: Ping
        Insert: { id?: string; couple_id: string; sender_id: string; type: PingType; message?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['pings']['Insert']>
        Relationships: []
      }
      keep_alive: {
        Row: { id: number; pinged_at: string }
        Insert: { id?: never; pinged_at?: string }
        Update: { pinged_at?: string }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      accept_partner_request: { Args: { request_id: string }; Returns: string }
      cancel_empty_couple_space: { Args: {}; Returns: undefined }
      create_couple_space: { Args: {}; Returns: string }
      current_user_couple_id: { Args: {}; Returns: string | null }
      join_couple_by_code: { Args: { code: string }; Returns: string }
      list_partner_requests: { Args: {}; Returns: PartnerRequestWithProfiles[] }
      search_profiles: { Args: { search_term: string }; Returns: Array<Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>> }
      send_partner_request: { Args: { receiver_id: string }; Returns: string }
      unpair_couple: { Args: {}; Returns: undefined }
    }
    Enums: {
      support_mode: SupportMode
      partner_request_status: PartnerRequestStatus
      ping_type: PingType
    }
    CompositeTypes: Record<string, never>
  }
}
