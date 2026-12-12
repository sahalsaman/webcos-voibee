
import type { ItineraryItem } from "@/types";
export interface BookingConfirmation {
    _id: string;
    bookingNumber: string;
    travelerDetails: {
        name: string;
        email: string;
        phone?: string;
        /** Older bookings. */
        mobile?: string;
        travellers: number;
        departureCity?: string;
        adults?: number;
        childrenWithBed?: number;
        childrenWithoutBed?: number;
        infants?: number;
        notes?: string;
    };
    seats: number;
    travelStartDate: string;
    travelEndDate: string;
    sellingPrice: number;
    /** Package price incl. hotel upgrades, add-ons, visa/permit fees and activities. */
    totalAmount: number;
    /** Flights paid in the same payment; not part of totalAmount. */
    flightAmount?: number;
    packageAmount?: number;
    priceLines?: Array<{ type: string; label: string; count: number; free: number; unitPrice: number; amount: number }>;
    extrasAmount?: number;
    complianceFee?: number;
    activityAmount?: number;
    hotelSelections?: Array<{ day: number; name: string; isDefault: boolean; amount: number }>;
    addons?: Array<{ name: string; amount: number; quantity?: number; priceBasis?: string }>;
    flights?: {
        status: string;
        transactionIds: number[];
        journeys: Array<{ label: string; from: string; to: string; fromCity: string; toCity: string; departure: string; arrival: string; airline: string; flightNos: string; pnr: string }>;
    } | null;
    status: string;
    paymentStatus: string;
    createdAt: string;
    trip: {
        title: string;
        slug: string;
        destination: string;
        country: string;
        pickupLocation?: string;
        images: string[];
        itinerary: ItineraryItem[];
    };
    payment?: {
        razorpayOrderId?: string;
        razorpayPaymentId?: string;
        method?: string;
        currency?: string;
        notes?: {
            confirmationToken?: string;
        };
    };
}
export declare function getAuthorizedBookingConfirmation(reference: string, token?: string): Promise<BookingConfirmation | null>;
