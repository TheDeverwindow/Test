document.addEventListener('DOMContentLoaded', () => {
    const bouton = document.getElementById('actionBtn');
    const message = document.getElementById('message');

    bouton.addEventListener('click', () => {
        message.classList.toggle('hidden');
        
        if (!message.classList.contains('hidden')) {
            bouton.textContent = 'Masquer le message';
        } else {
            bouton.textContent = 'Cliquez ici';
        }
    });
});
