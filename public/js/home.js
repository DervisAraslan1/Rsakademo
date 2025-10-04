// src/public/js/home.js
document.addEventListener('DOMContentLoaded', function () {
    // Mobilde kategori toggle'ları için event delegation
    if (window.innerWidth <= 768) {
        document.querySelectorAll('.category-toggle').forEach(btn => {
            btn.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();

                const categoryGroup = this.closest('.category-group');
                const children = categoryGroup.querySelector('.category-children');

                children.classList.toggle('expanded');
                this.classList.toggle('expanded');
            });
        });
    }
});