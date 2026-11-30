export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      likes: {
        Row: {
          created_at: string
          genres: number[]
          media_type: string
          poster_path: string | null
          title: string | null
          tmdb_id: number
          user_id: string
        }
        Insert: {
          created_at?: string
          genres?: number[]
          media_type: string
          poster_path?: string | null
          title?: string | null
          tmdb_id: number
          user_id: string
        }
        Update: {
          created_at?: string
          genres?: number[]
          media_type?: string
          poster_path?: string | null
          title?: string | null
          tmdb_id?: number
          user_id?: string
        }
        Relationships: []
      }
      playback: {
        Row: {
          episode: number | null
          media_type: string
          season: number | null
          server: string | null
          title: string | null
          tmdb_id: number
          updated_at: string
          user_id: string
        }
        Insert: {
          episode?: number | null
          media_type: string
          season?: number | null
          server?: string | null
          title?: string | null
          tmdb_id: number
          updated_at?: string
          user_id: string
        }
        Update: {
          episode?: number | null
          media_type?: string
          season?: number | null
          server?: string | null
          title?: string | null
          tmdb_id?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      watch_history: {
        Row: {
          genres: number[]
          language: string | null
          media_type: string
          poster_path: string | null
          title: string
          tmdb_id: number
          user_id: string
          watched_at: string
        }
        Insert: {
          genres?: number[]
          language?: string | null
          media_type: string
          poster_path?: string | null
          title: string
          tmdb_id: number
          user_id: string
          watched_at?: string
        }
        Update: {
          genres?: number[]
          language?: string | null
          media_type?: string
          poster_path?: string | null
          title?: string
          tmdb_id?: number
          user_id?: string
          watched_at?: string
        }
        Relationships: []
      }
      watchlist: {
        Row: {
          added_at: string
          genres: number[]
          language: string | null
          media_type: string
          poster_path: string | null
          title: string
          tmdb_id: number
          user_id: string
        }
        Insert: {
          added_at?: string
          genres?: number[]
          language?: string | null
          media_type: string
          poster_path?: string | null
          title: string
          tmdb_id: number
          user_id: string
        }
        Update: {
          added_at?: string
          genres?: number[]
          language?: string | null
          media_type?: string
          poster_path?: string | null
          title?: string
          tmdb_id?: number
          user_id?: string
        }
        Relationships: []
      }
      brands: {
        Row: {
          created_at: string
          dead_at: string | null
          domain: string
          id: number
          router_id: string | null
          status: string
          tld_risk_score: number
        }
        Insert: {
          created_at?: string
          dead_at?: string | null
          domain: string
          id?: number
          router_id?: string | null
          status?: string
          tld_risk_score?: number
        }
        Update: {
          created_at?: string
          dead_at?: string | null
          domain?: string
          id?: number
          router_id?: string | null
          status?: string
          tld_risk_score?: number
        }
        Relationships: []
      }
      downloads: {
        Row: {
          added_at: string
          audio_track: string
          checksum: string | null
          codec: string
          file_size_bytes: number
          host_id: number
          id: number
          media_type: string
          resolution: string
          status: string
          title_id: number
          url_b64: string
          verified_at: string | null
        }
        Insert: {
          added_at?: string
          audio_track: string
          checksum?: string | null
          codec: string
          file_size_bytes?: number
          host_id: number
          id?: number
          media_type: string
          resolution: string
          status?: string
          title_id: number
          url_b64: string
          verified_at?: string | null
        }
        Update: {
          added_at?: string
          audio_track?: string
          checksum?: string | null
          codec?: string
          file_size_bytes?: number
          host_id?: number
          id?: number
          media_type?: string
          resolution?: string
          status?: string
          title_id?: number
          url_b64?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "downloads_host_id_fkey"
            columns: ["host_id"]
            isOneToOne: false
            referencedRelation: "hosts"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          categories: string[]
          contact_email: string | null
          created_at: string
          guest_fingerprint: string | null
          id: number
          is_public: boolean
          loves: string | null
          page_path: string | null
          public_note: string | null
          public_title: string | null
          public_title_hi: string | null
          rating: number
          release_id: string | null
          status: string
          updated_at: string
          user_id: string | null
          wants_next: string | null
        }
        Insert: {
          categories?: string[]
          contact_email?: string | null
          created_at?: string
          guest_fingerprint?: string | null
          id?: number
          is_public?: boolean
          loves?: string | null
          page_path?: string | null
          public_note?: string | null
          public_title?: string | null
          public_title_hi?: string | null
          rating: number
          release_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          wants_next?: string | null
        }
        Update: {
          categories?: string[]
          contact_email?: string | null
          created_at?: string
          guest_fingerprint?: string | null
          id?: number
          is_public?: boolean
          loves?: string | null
          page_path?: string | null
          public_note?: string | null
          public_title?: string | null
          public_title_hi?: string | null
          rating?: number
          release_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string | null
          wants_next?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "users"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback_votes: {
        Row: {
          created_at: string
          feedback_id: number
          id: number
          user_id: string | null
          voter_fingerprint: string | null
        }
        Insert: {
          created_at?: string
          feedback_id: number
          id?: number
          user_id?: string | null
          voter_fingerprint?: string | null
        }
        Update: {
          created_at?: string
          feedback_id?: number
          id?: number
          user_id?: string | null
          voter_fingerprint?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "feedback_votes_feedback_id_fkey"
            columns: ["feedback_id"]
            isOneToOne: false
            referencedRelation: "feedback"
            referencedColumns: ["id"]
          },
        ]
      }
      hosts: {
        Row: {
          dmca_velocity: number
          durability_rank: number
          id: number
          is_p2p: boolean
          name: string
          requires_shortener: boolean
        }
        Insert: {
          dmca_velocity?: number
          durability_rank?: number
          id?: number
          is_p2p?: boolean
          name: string
          requires_shortener?: boolean
        }
        Update: {
          dmca_velocity?: number
          durability_rank?: number
          id?: number
          is_p2p?: boolean
          name?: string
          requires_shortener?: boolean
        }
        Relationships: []
      }
      links_health: {
        Row: {
          checked_at: string
          download_id: number
          id: number
          latency_ms: number | null
          result: string
        }
        Insert: {
          checked_at?: string
          download_id: number
          id?: number
          latency_ms?: number | null
          result: string
        }
        Update: {
          checked_at?: string
          download_id?: number
          id?: number
          latency_ms?: number | null
          result?: string
        }
        Relationships: [
          {
            foreignKeyName: "links_health_download_id_fkey"
            columns: ["download_id"]
            isOneToOne: false
            referencedRelation: "downloads"
            referencedColumns: ["id"]
          },
        ]
      }
      mirrors: {
        Row: {
          brand_id: number
          domain: string
          http_status: number | null
          id: number
          last_checked: string | null
          ssl_valid: boolean | null
          type: string
        }
        Insert: {
          brand_id: number
          domain: string
          http_status?: number | null
          id?: number
          last_checked?: string | null
          ssl_valid?: boolean | null
          type?: string
        }
        Update: {
          brand_id?: number
          domain?: string
          http_status?: number | null
          id?: number
          last_checked?: string | null
          ssl_valid?: boolean | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "mirrors_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          created_at: string
          download_id: number
          id: number
          reason: string
          user_fingerprint: string
        }
        Insert: {
          created_at?: string
          download_id: number
          id?: number
          reason: string
          user_fingerprint: string
        }
        Update: {
          created_at?: string
          download_id?: number
          id?: number
          reason?: string
          user_fingerprint?: string
        }
        Relationships: [
          {
            foreignKeyName: "reports_download_id_fkey"
            columns: ["download_id"]
            isOneToOne: false
            referencedRelation: "downloads"
            referencedColumns: ["id"]
          },
        ]
      }
      watch_party_rooms: {
        Row: {
          backdrop_path: string | null
          capacity: number
          closed_at: string | null
          created_at: string
          episode: number | null
          expires_at: string
          host_id: string
          id: string
          media_type: string
          season: number | null
          status: string
          title: string
          tmdb_id: number
        }
        Insert: {
          backdrop_path?: string | null
          capacity?: number
          closed_at?: string | null
          created_at?: string
          episode?: number | null
          expires_at: string
          host_id: string
          id?: string
          media_type: string
          season?: number | null
          status?: string
          title: string
          tmdb_id: number
        }
        Update: {
          backdrop_path?: string | null
          capacity?: number
          closed_at?: string | null
          created_at?: string
          episode?: number | null
          expires_at?: string
          host_id?: string
          id?: string
          media_type?: string
          season?: number | null
          status?: string
          title?: string
          tmdb_id?: number
        }
        Relationships: []
      }
      watch_party_members: {
        Row: {
          display_name: string
          joined_at: string
          last_seen_at: string
          role: string
          room_id: string
          user_id: string
        }
        Insert: {
          display_name: string
          joined_at?: string
          last_seen_at?: string
          role?: string
          room_id: string
          user_id: string
        }
        Update: {
          display_name?: string
          joined_at?: string
          last_seen_at?: string
          role?: string
          room_id?: string
          user_id?: string
        }
        Relationships: []
      }
      watch_party_messages: {
        Row: {
          author_name: string
          body: string
          created_at: string
          id: number
          room_id: string
          user_id: string
        }
        Insert: {
          author_name: string
          body: string
          created_at?: string
          id?: number
          room_id: string
          user_id: string
        }
        Update: {
          author_name?: string
          body?: string
          created_at?: string
          id?: number
          room_id?: string
          user_id?: string
        }
        Relationships: []
      }
      watch_party_comments: {
        Row: {
          author_name: string
          body: string
          created_at: string
          id: number
          position_seconds: number
          room_id: string
          user_id: string
        }
        Insert: {
          author_name: string
          body: string
          created_at?: string
          id?: number
          position_seconds: number
          room_id: string
          user_id: string
        }
        Update: {
          author_name?: string
          body?: string
          created_at?: string
          id?: number
          position_seconds?: number
          room_id?: string
          user_id?: string
        }
        Relationships: []
      }
      watch_party_playback: {
        Row: {
          is_playing: boolean
          position_seconds: number
          room_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          is_playing?: boolean
          position_seconds?: number
          room_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          is_playing?: boolean
          position_seconds?: number
          room_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      watch_party_create_room: {
        Args: {
          p_invite_token_hash: string
          p_tmdb_id: number
          p_media_type: string
          p_title: string
          p_backdrop_path?: string | null
          p_season?: number | null
          p_episode?: number | null
          p_capacity?: number
          p_ttl_minutes?: number
        }
        Returns: Json
      }
      watch_party_resolve_invite: {
        Args: {
          p_room_id: string
          p_invite_token_hash: string
        }
        Returns: Json
      }
      watch_party_join_room: {
        Args: {
          p_room_id: string
          p_invite_token_hash: string
          p_display_name?: string | null
        }
        Returns: Json
      }
      watch_party_send_message: {
        Args: {
          p_room_id: string
          p_body: string
        }
        Returns: Json
      }
      watch_party_add_comment: {
        Args: {
          p_room_id: string
          p_body: string
          p_position_seconds: number
        }
        Returns: Json
      }
      watch_party_list_comments: {
        Args: {
          p_room_id: string
          p_max_position_seconds?: number | null
        }
        Returns: Json
      }
      watch_party_update_playback: {
        Args: {
          p_room_id: string
          p_position_seconds: number
          p_is_playing: boolean
        }
        Returns: Json
      }
      watch_party_touch_member: {
        Args: {
          p_room_id: string
        }
        Returns: Json
      }
      watch_party_close_room: {
        Args: {
          p_room_id: string
        }
        Returns: Json
      }
      watch_party_leave_room: {
        Args: {
          p_room_id: string
        }
        Returns: Json
      }
      watch_party_is_member: {
        Args: {
          p_room_id: string
        }
        Returns: boolean
      }
      watch_party_is_host: {
        Args: {
          p_room_id: string
        }
        Returns: boolean
      }
      analytics_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      feedback_list: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_status?: string | null
        }
        Returns: Json
      }
      feedback_mine: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      feedback_admin_update: {
        Args: {
          p_id: number
          p_status: string
          p_public_title?: string | null
          p_public_title_hi?: string | null
          p_public_note?: string | null
          p_is_public?: boolean
          p_release_id?: string | null
        }
        Returns: Json
      }
      roadmap_list: {
        Args: {
          p_limit?: number
          p_fingerprint?: string | null
          p_status?: string | null
          p_release_id?: string | null
        }
        Returns: Json
      }
      roadmap_vote: {
        Args: {
          p_feedback_id: number
          p_fingerprint?: string | null
        }
        Returns: Json
      }
      downloads_due_for_check: {
        Args: {
          p_limit?: number
        }
        Returns: {
          download_id: number
          title_id: number
          media_type: string
          host_id: number
          url_b64: string
        }[]
      }
      resolve_domain_route: {
        Args: {
          p_host: string
        }
        Returns: {
          action: string
          matched_brand_id: number | null
          matched_status: string | null
          redirect_domain: string | null
        }[]
      }
      track_analytics_event: {
        Args: {
          p_event: string
          p_path: string
          p_referrer: string
          p_visitor_id: string
          p_session_id: string
          p_user_agent: string
          p_country: string
          p_device: string
        }
        Returns: undefined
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
