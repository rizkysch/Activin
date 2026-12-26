export interface Activity {
    id : number;
    title : string;
    category : string;
    location : string;
    date : string;
    time : string;
    participants : number;
    maxParticipants : number;
    status?: string;
    organizerId?: string | null;
    imageUrl : string;
    latitude?: number | null;
    longitude?: number | null;
}
