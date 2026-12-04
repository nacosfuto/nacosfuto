import React from 'react';
import { FiArrowRight } from 'react-icons/fi';
import { getCloudinaryAssetUrl } from '@nacos/media';
import { Reveal } from '@nacos/animations';

const TechTeamSection = () => {
    const team = [
        {
            name: "Nestor Anyanwu",
            role: "PM/Lead Developer",
            image: getCloudinaryAssetUrl('nacos8') || "https://res.cloudinary.com/a2mmcttn/image/upload/v1788569335/nacos/gallery/nacos8.jpg",
            portfolio: "https://www.linkedin.com/in/nestoranyanwu"
        },
        {
            name: "Kelechukwu Okere",
            role: "QA/UX Personnel",
            image: getCloudinaryAssetUrl('nacos9') || "https://res.cloudinary.com/a2mmcttn/image/upload/v1788569336/nacos/gallery/nacos9.jpg",
            portfolio: "https://www.linkedin.com/in/kelechukwu-okere-7173b52a7/"
        },
        {
            name: "Daniel Maduka",
            role: "Consultant Developer",
            image: getCloudinaryAssetUrl('nacos11') || "https://res.cloudinary.com/a2mmcttn/image/upload/v1788569329/nacos/gallery/nacos11.jpg",
            portfolio: "https://www.linkedin.com/in/daniel-maduka-a312b7345/"
        },
        {
            name: "Dumebi Oruche",
            role: "Associate Developer",
            image: getCloudinaryAssetUrl('nacos10') || "https://res.cloudinary.com/a2mmcttn/image/upload/v1788569328/nacos/gallery/nacos10.jpg",
            portfolio: "https://www.linkedin.com/in/dumebioruche/"
        }
    ];

    return (
        <section className="py-16 lg:py-24 bg-white dark:bg-[#041801] border-t border-gray-200/80 dark:border-[#138601]/30 transition-colors duration-300">
            <div className="site-container text-center">
                <Reveal y={20}>
                    <h2 className="text-3xl sm:text-4xl font-extrabold text-black dark:text-white mb-3 tracking-tight leading-tight">
                        Developed by the <span className="text-[#138601] dark:text-[#4bd043]">ICT Team</span>
                    </h2>
                    <p className="text-base text-gray-700 dark:text-gray-300 max-w-2xl mx-auto mb-12 leading-relaxed">
                        Built with passion by the NACOS Synergy ICT Team 2025/2026.
                    </p>
                </Reveal>

                <Reveal staggerSelector=".team-card" stagger={0.07} y={24} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto justify-items-center">
                    {team.map((member, index) => (
                        <div
                            key={index}
                            className="team-card w-full max-w-[280px] rounded-[var(--radius-card)] overflow-hidden border border-gray-200 dark:border-[#138601]/30 bg-white dark:bg-[#083002] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-md)] hover:border-[#138601] dark:hover:border-[#4bd043] transform hover:-translate-y-1 transition-all duration-300 relative flex flex-col justify-between"
                        >
                            {/* Top abstract gradient mesh */}
                            <div className="h-16 w-full bg-gradient-to-r from-[#138601]/30 via-[#3db92c]/40 to-[#083002]/30 relative">
                                <div className="absolute inset-0 backdrop-blur-sm" />
                            </div>

                            {/* Overlapping Profile Photo */}
                            <div className="-mt-10 flex justify-center z-10">
                                <div className="w-20 h-20 rounded-full p-1 bg-gradient-to-tr from-[#138601] to-[#4bd043] shadow-md">
                                    <div className="w-full h-full rounded-full overflow-hidden border-2 border-white dark:border-[#083002] bg-[#041801] flex items-center justify-center">
                                        {member.image ? (
                                            <img
                                                src={member.image}
                                                alt={member.name}
                                                className="w-full h-full object-cover grayscale hover:grayscale-0 transition-all duration-500"
                                            />
                                        ) : (
                                            <div className="w-full h-full bg-gradient-to-br from-[#138601] to-[#041801] flex items-center justify-center text-white font-black text-lg tracking-wider">
                                                {member.name.split(' ').map(n => n[0]).join('')}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Info & Details */}
                            <div className="px-6 pt-4 pb-6 flex-grow flex flex-col justify-between text-center items-center">
                                <div className="mb-6">
                                    <h3 className="text-base font-bold text-black dark:text-white tracking-tight mb-1">{member.name}</h3>
                                    <p className="text-xs font-semibold text-[#138601] dark:text-[#4bd043]">{member.role}</p>
                                </div>

                                <a
                                    href={member.portfolio}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="btn-primary w-full flex items-center justify-center gap-2 px-6 py-2.5 bg-[#138601] hover:bg-[#0f6c01] text-white font-medium tracking-[-0.005em] text-sm rounded-[var(--radius-button)] shadow-[var(--shadow-xs)] hover:shadow-[var(--shadow-sm)] transition-all duration-300 active:scale-[0.99] cursor-pointer min-h-[44px]"
                                >
                                    <span>View Portfolio</span>
                                    <FiArrowRight className="text-xs" />
                                </a>
                            </div>
                        </div>
                    ))}
                </Reveal>
            </div>
        </section>
    );
};

export default TechTeamSection;
