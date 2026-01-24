const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
    const tokens = await prisma.passwordResetToken.findMany({
        where: {
            expires_at: { gt: new Date() }
        },
        orderBy: {
            created_at: 'desc'
        },
        take: 5
    });
    
    console.log('Recent valid tokens:', tokens.length);
    tokens.forEach(t => {
        console.log('  Token ID:', t.id);
        console.log('  User ID:', t.usuario_id);
        console.log('  Used at:', t.used_at);
        console.log('  Expires:', t.expires_at);
        console.log('  Hash length:', t.token?.length);
        console.log('---');
    });
    
    await prisma.$disconnect();
}

check().catch(console.error);
