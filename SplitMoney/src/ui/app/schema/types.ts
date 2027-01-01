export type Expense = {
    expenseId: string;
    type: 'GROUP' | 'NON_GROUP';
    name: string;
    amount: number;
    paidBy: string;
    shares: { userId: string; amount: number; paid: boolean }[];
}

/** groupCode is null for groups the user is not a member of. */
export type Group = {
    id: string;
    name: string;
    description: string | null;
    groupCode: string | null;
    isMember: boolean;
}
